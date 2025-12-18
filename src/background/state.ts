import { isRestrictedUrl, mergeRefreshConfig, normalizeUrlScope } from "../shared/dom";
import { loadRoot } from "../shared/storage";
import { type DeepPartial, type RefreshConfig, type RefreshDefaults } from "../shared/types";

type ActiveTask = {
  tabId: number;
  config: RefreshConfig;
};

const sessionKey = "activeTasks";

async function getAllTasks(): Promise<Record<string, ActiveTask>> {
  const res = await chrome.storage.session.get(sessionKey);
  const raw = res[sessionKey] as Record<string, ActiveTask> | undefined;
  return raw ?? {};
}

async function setAllTasks(tasks: Record<string, ActiveTask>): Promise<void> {
  await chrome.storage.session.set({ [sessionKey]: tasks });
}

export async function upsertTask(tabId: number, patch: RefreshConfig | DeepPartial<RefreshConfig>) {
  const tasks = await getAllTasks();
  const existing = tasks[String(tabId)];
  const next: ActiveTask = existing
    ? { ...existing, config: mergeRefreshConfig(existing.config, patch as DeepPartial<RefreshConfig>) }
    : { tabId, config: patch as RefreshConfig };
  tasks[String(tabId)] = next;
  await setAllTasks(tasks);
}

export async function stopTask(tabId: number) {
  const tasks = await getAllTasks();
  delete tasks[String(tabId)];
  await setAllTasks(tasks);
}

export async function getTaskConfig(tabId: number): Promise<RefreshConfig | null> {
  const tasks = await getAllTasks();
  return tasks[String(tabId)]?.config ?? null;
}

export async function ensureContentScript(tabId: number): Promise<void> {
  let tabUrl: string | undefined;
  try {
    const tab = await chrome.tabs.get(tabId);
    tabUrl = tab.url ?? undefined;
  } catch {
    // If we can't read tab URL, we still try to inject; Chrome will reject if it's restricted.
  }

  if (tabUrl) {
    const restricted = isRestrictedUrl(tabUrl);
    if (restricted.restricted) {
      throw new Error(restricted.reason);
    }
  }

  try {
    await chrome.tabs.sendMessage(tabId, { type: "ENGINE_PING" });
    return;
  } catch {
    // fall through to injection
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["contentScript.js"],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    if (tabUrl?.startsWith("file://")) {
      throw new Error(
        'To run on file:// URLs, enable "Allow access to file URLs" in Chrome → Extensions → Smart Auto Refresh → Details.',
      );
    }

    throw new Error(
      message.includes("Cannot access") || message.includes("Extension manifest must request permission")
        ? "Couldn’t inject on this page. Try a normal website tab (http/https) or check site permissions."
        : message || "Couldn’t inject on this page.",
    );
  }
}

function buildConfigForUrl(
  defaults: RefreshDefaults,
  url: string,
  opts: { advancedMode: boolean; badgeEnabled: boolean },
): RefreshConfig {
  const { scopeUrl, scopeDomain } = normalizeUrlScope(url);
  const advanced = defaults.advanced ? { ...defaults.advanced } : { enabled: false };
  advanced.enabled = opts.advancedMode;

  return {
    ...defaults,
    scopeUrl,
    scopeDomain,
    badge: { enabled: opts.badgeEnabled },
    advanced,
  };
}

function originPatternForUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return `${u.protocol}//${u.hostname}/*`;
  } catch {
    return null;
  }
}

async function autoResumeOnStartup(): Promise<void> {
  const optionalHostPermissions = (
    chrome.runtime.getManifest() as unknown as { optional_host_permissions?: unknown }
  ).optional_host_permissions;
  if (!Array.isArray(optionalHostPermissions) || optionalHostPermissions.length === 0) return;
  const root = await loadRoot();
  if (!root.globals.advancedMode) return;
  if (!root.autoResume.enabled) return;

  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (typeof tab.id !== "number") continue;
    const url = tab.url;
    if (!url) continue;
    const restricted = isRestrictedUrl(url);
    if (restricted.restricted) continue;

    const hostname = normalizeUrlScope(url).scopeDomain;
    const defaults = root.autoResume.domains[hostname];
    if (!defaults) continue;

    const origin = originPatternForUrl(url);
    if (origin) {
      const has = await chrome.permissions.contains({ origins: [origin] });
      if (!has) continue;
    }

    const config = buildConfigForUrl(defaults, url, {
      advancedMode: root.globals.advancedMode,
      badgeEnabled: root.globals.badgeEnabled,
    });

    try {
      await ensureContentScript(tab.id);
      await upsertTask(tab.id, config);
      await chrome.tabs.sendMessage(tab.id, {
        type: "ENGINE_START",
        tabId: tab.id,
        config,
        resume: false,
      });
    } catch {
      // Ignore and keep going; the user can use the popup to resume manually.
      await stopTask(tab.id);
    }
  }
}

type ResumeAllResult = { resumedCount: number; skippedCount: number };

export async function resumeAllAutoResumeTabs(activeTab?: {
  tabId: number;
  url: string;
}): Promise<ResumeAllResult> {
  const root = await loadRoot();
  if (!root.globals.advancedMode) return { resumedCount: 0, skippedCount: 0 };
  if (!root.autoResume.enabled) return { resumedCount: 0, skippedCount: 0 };

  const configuredDomains = Object.keys(root.autoResume.domains);
  if (!configuredDomains.length) return { resumedCount: 0, skippedCount: 0 };

  const tabs = await chrome.tabs.query({});
  const candidates = new Map<number, { url: string; allowActiveTabFallback: boolean }>();

  for (const tab of tabs) {
    if (typeof tab.id !== "number") continue;
    if (typeof tab.url !== "string" || !tab.url) continue;
    candidates.set(tab.id, { url: tab.url, allowActiveTabFallback: false });
  }

  if (activeTab && typeof activeTab.tabId === "number" && typeof activeTab.url === "string") {
    candidates.set(activeTab.tabId, { url: activeTab.url, allowActiveTabFallback: true });
  }

  let resumedCount = 0;
  let skippedCount = 0;

  for (const [tabId, candidate] of candidates) {
    const url = candidate.url;
    const restricted = isRestrictedUrl(url);
    if (restricted.restricted) {
      skippedCount += 1;
      continue;
    }

    const hostname = normalizeUrlScope(url).scopeDomain;
    const defaults = root.autoResume.domains[hostname];
    if (!defaults) {
      skippedCount += 1;
      continue;
    }

    const origin = originPatternForUrl(url);
    if (origin && !candidate.allowActiveTabFallback) {
      const has = await chrome.permissions.contains({ origins: [origin] });
      if (!has) {
        skippedCount += 1;
        continue;
      }
    }

    const config = buildConfigForUrl(defaults, url, {
      advancedMode: root.globals.advancedMode,
      badgeEnabled: root.globals.badgeEnabled,
    });

    try {
      await ensureContentScript(tabId);
      await upsertTask(tabId, config);
      await chrome.tabs.sendMessage(tabId, {
        type: "ENGINE_START",
        tabId,
        config,
        resume: false,
      });
      resumedCount += 1;
    } catch {
      await stopTask(tabId);
      skippedCount += 1;
    }
  }

  return { resumedCount, skippedCount };
}

export function initState() {
  chrome.tabs.onRemoved.addListener((tabId) => {
    void stopTask(tabId);
  });

  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status !== "complete") return;
    void (async () => {
      const tasks = await getAllTasks();
      const task = tasks[String(tabId)];
      if (!task) return;
      try {
        await ensureContentScript(tabId);
        await chrome.tabs.sendMessage(tabId, {
          type: "ENGINE_START",
          tabId,
          config: task.config,
          resume: true,
        });
      } catch {
        await stopTask(tabId);
      }
    })();
  });

  chrome.runtime.onStartup.addListener(() => {
    void autoResumeOnStartup();
  });
}
