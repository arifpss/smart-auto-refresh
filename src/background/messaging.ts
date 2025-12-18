import { clearBadge, setBadge } from "./badge";
import { ensureContentScript, getTaskConfig, resumeAllAutoResumeTabs, stopTask, upsertTask } from "./state";
import { requestHostPermissions, requestNotificationsPermission } from "./permissions";
import { notifyTab } from "./notifications";
import {
  clearCustomSound,
  deleteDomainDefault,
  exportJson,
  importJson,
  loadGlobals,
  setAutoResumeDomain,
  setAutoResumeEnabled,
  setCustomSound,
  setDefaults,
  setDomainDefault,
  setGlobals,
  updateProfiles,
} from "../shared/storage";
import {
  type BackgroundRequest,
  type BackgroundResponse,
  type ContentToBackgroundMessage,
  type EngineStatus,
  type RefreshConfig,
} from "../shared/types";

async function sendEngineStartWithRetry(tabId: number, config: RefreshConfig): Promise<void> {
  const payload = { type: "ENGINE_START", tabId, config, resume: false } as const;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await chrome.tabs.sendMessage(tabId, payload);
      return;
    } catch {
      // Try re-injecting once, then retry shortly.
      try {
        await ensureContentScript(tabId);
      } catch {
        // ignore and retry send anyway
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  // Final attempt throws a useful error.
  await chrome.tabs.sendMessage(tabId, payload);
}

async function handleBackgroundRequest<T extends BackgroundRequest>(
  msg: T,
): Promise<BackgroundResponse<T>> {
  switch (msg.type) {
    case "GET_GLOBALS":
      return (await loadGlobals()) as BackgroundResponse<T>;
    case "SET_GLOBALS":
      await setGlobals(msg.patch);
      return { ok: true } as BackgroundResponse<T>;
    case "SET_DEFAULTS":
      await setDefaults(msg.patch);
      return { ok: true } as BackgroundResponse<T>;
    case "ADD_PROFILE":
      await updateProfiles((profiles, defaults) => {
        const id = crypto.randomUUID();
        profiles.push({ id, name: msg.name, config: defaults });
        return profiles;
      });
      return { ok: true } as BackgroundResponse<T>;
    case "UPDATE_PROFILE":
      await updateProfiles((profiles) =>
        profiles.map((p) => (p.id === msg.profileId ? { ...p, ...msg.patch } : p)),
      );
      return { ok: true } as BackgroundResponse<T>;
    case "SET_PROFILE_CONFIG":
      await updateProfiles((profiles) =>
        profiles.map((p) => (p.id === msg.profileId ? { ...p, config: msg.config } : p)),
      );
      return { ok: true } as BackgroundResponse<T>;
    case "DUPLICATE_PROFILE":
      await updateProfiles((profiles) => {
        const src = profiles.find((p) => p.id === msg.profileId);
        if (!src) return profiles;
        profiles.push({
          id: crypto.randomUUID(),
          name: `${src.name} (copy)`,
          config: src.config,
        });
        return profiles;
      });
      return { ok: true } as BackgroundResponse<T>;
    case "DELETE_PROFILE":
      await updateProfiles((profiles) => profiles.filter((p) => p.id !== msg.profileId));
      return { ok: true } as BackgroundResponse<T>;
    case "SET_DOMAIN_DEFAULT":
      await setDomainDefault(msg.domain, msg.config);
      return { ok: true } as BackgroundResponse<T>;
    case "DELETE_DOMAIN_DEFAULT":
      await deleteDomainDefault(msg.domain);
      return { ok: true } as BackgroundResponse<T>;
    case "SET_AUTO_RESUME_ENABLED":
      await setAutoResumeEnabled(msg.enabled);
      return { ok: true } as BackgroundResponse<T>;
    case "SET_AUTO_RESUME_DOMAIN":
      await setAutoResumeDomain(msg.domain, msg.enabled);
      return { ok: true } as BackgroundResponse<T>;
    case "SET_CUSTOM_SOUND":
      await setCustomSound(msg.name, msg.dataUrl);
      return { ok: true } as BackgroundResponse<T>;
    case "CLEAR_CUSTOM_SOUND":
      await clearCustomSound();
      return { ok: true } as BackgroundResponse<T>;
    case "HAS_NOTIFICATIONS_PERMISSION": {
      const enabled = await chrome.permissions.contains({ permissions: ["notifications"] });
      return { enabled } as BackgroundResponse<T>;
    }
    case "REQUEST_PERMISSION": {
      if (msg.kind === "notifications") {
        const granted = await requestNotificationsPermission();
        return { granted } as BackgroundResponse<T>;
      }
      if (msg.kind === "hosts") {
        const granted = await requestHostPermissions(msg.origins);
        return { granted } as BackgroundResponse<T>;
      }
      return { granted: false } as BackgroundResponse<T>;
    }
    case "EXPORT_JSON":
      return (await exportJson()) as BackgroundResponse<T>;
    case "IMPORT_JSON":
      return (await importJson(msg.jsonText)) as BackgroundResponse<T>;
    case "START":
      await ensureContentScript(msg.tabId);
      await upsertTask(msg.tabId, msg.config);
      await sendEngineStartWithRetry(msg.tabId, msg.config);
      return { ok: true } as BackgroundResponse<T>;
    case "STOP":
      await stopTask(msg.tabId);
      await chrome.tabs.sendMessage(msg.tabId, { type: "ENGINE_STOP" });
      await clearBadge(msg.tabId);
      return { ok: true } as BackgroundResponse<T>;
    case "UPDATE_CONFIG":
      await upsertTask(msg.tabId, msg.partial);
      await chrome.tabs.sendMessage(msg.tabId, { type: "ENGINE_UPDATE_CONFIG", partial: msg.partial });
      return { ok: true } as BackgroundResponse<T>;
    case "STATUS": {
      const config = await getTaskConfig(msg.tabId);
      try {
        const raw = (await chrome.tabs.sendMessage(msg.tabId, {
          type: "ENGINE_GET_STATUS",
        })) as unknown;
        const status = raw as EngineStatus;
        return { ...status, config: config ?? undefined } as BackgroundResponse<T>;
      } catch {
        return {
          running: false,
          remainingMs: 0,
          effectiveIntervalSeconds: 0,
          config: config ?? undefined,
        } as BackgroundResponse<T>;
      }
    }
    case "RESUME_ALL": {
      const res = await resumeAllAutoResumeTabs(msg.activeTab);
      return { ok: true, ...res } as BackgroundResponse<T>;
    }
    case "FOCUS_TAB":
      await chrome.tabs.update(msg.tabId, { active: true });
      return { ok: true } as BackgroundResponse<T>;
    case "HARD_RELOAD":
      await chrome.tabs.reload(msg.tabId, { bypassCache: true });
      return { ok: true } as BackgroundResponse<T>;
    default: {
      const exhaustive: never = msg;
      return exhaustive;
    }
  }
}

async function handleContentMessage(
  msg: ContentToBackgroundMessage,
  sender: chrome.runtime.MessageSender,
): Promise<void> {
  if (msg.type === "BADGE_SET") {
    await setBadge(msg.tabId, msg.text);
    return;
  }
  if (msg.type === "BADGE_CLEAR") {
    await clearBadge(msg.tabId);
    return;
  }
  if (msg.type === "ENGINE_STOPPED") {
    if (typeof sender.tab?.id === "number") {
      await stopTask(sender.tab.id);
      await clearBadge(sender.tab.id);
    }
    return;
  }
  if (msg.type === "HARD_RELOAD_REQUEST") {
    await chrome.tabs.reload(msg.tabId, { bypassCache: true });
    return;
  }
  if (msg.type === "FOCUS_TAB_REQUEST") {
    await chrome.tabs.update(msg.tabId, { active: true });
    return;
  }
  if (msg.type === "NOTIFY_REQUEST") {
    await notifyTab(msg.tabId, msg.title, msg.message);
    return;
  }
  if (msg.type === "OPEN_URL_REQUEST") {
    await chrome.tabs.create({ url: msg.url });
    return;
  }
}

export function initMessaging() {
  chrome.runtime.onMessage.addListener((msg: unknown, sender, sendResponse) => {
    const isObject = typeof msg === "object" && msg !== null;
    if (!isObject || !("type" in (msg as Record<string, unknown>))) return;

    const type = (msg as { type: string }).type;
    if (type.startsWith("ENGINE_") || type.startsWith("BADGE_") || type.endsWith("_REQUEST")) {
      void handleContentMessage(msg as ContentToBackgroundMessage, sender).then(() => sendResponse({ ok: true }));
      return true;
    }

    void handleBackgroundRequest(msg as BackgroundRequest).then(sendResponse);
    return true;
  });
}
