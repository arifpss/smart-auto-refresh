import cssText from "./styles.css?raw";
import { createEngine, type EngineHost } from "./engine";
import { type ContentToBackgroundMessage, type DeepPartial, type RefreshConfig } from "../shared/types";

declare global {
  interface Window {
    __smartAutoRefresh?: { started: boolean };
  }
}

function injectStylesOnce() {
  const id = "__smart_auto_refresh_styles__";
  if (document.getElementById(id)) return;
  const style = document.createElement("style");
  style.id = id;
  style.textContent = cssText;
  document.documentElement.appendChild(style);
}

type EngineRuntime = {
  tabId: number;
  config: RefreshConfig;
};

let runtime: EngineRuntime | null = null;

function sendToBackground(msg: ContentToBackgroundMessage) {
  void chrome.runtime.sendMessage(msg);
}

const host: EngineHost = {
  nowMs: () => Date.now(),
  getVisibility: () => document.visibilityState,
  setBadge: (tabId, text) => sendToBackground({ type: "BADGE_SET", tabId, text }),
  clearBadge: (tabId) => sendToBackground({ type: "BADGE_CLEAR", tabId }),
  hardReload: (tabId) => sendToBackground({ type: "HARD_RELOAD_REQUEST", tabId }),
  focusTab: (tabId) => sendToBackground({ type: "FOCUS_TAB_REQUEST", tabId }),
  notify: (tabId, title, message) =>
    sendToBackground({ type: "NOTIFY_REQUEST", tabId, title, message }),
  openUrl: (tabId, url) => sendToBackground({ type: "OPEN_URL_REQUEST", tabId, url }),
  engineStopped: (reason) => {
    if (runtime) sendToBackground({ type: "ENGINE_STOPPED", tabId: runtime.tabId, reason });
  },
};

const engine = createEngine(host);

injectStylesOnce();

if (window.__smartAutoRefresh?.started) {
  // Avoid double-initialization if the script is injected twice.
} else {
  window.__smartAutoRefresh = { started: true };

chrome.runtime.onMessage.addListener((msg: unknown, _sender, sendResponse) => {
  if (typeof msg !== "object" || msg === null) return;
  const m = msg as Record<string, unknown>;
  const type = typeof m.type === "string" ? m.type : "";

  if (type === "ENGINE_PING") {
    sendResponse({ ok: true });
    return;
  }

  if (type === "ENGINE_START") {
    const tabId = Number(m.tabId);
    const config = m.config as RefreshConfig;
    runtime = { tabId, config };
    engine.start({ tabId, config, resume: Boolean(m.resume) });
    sendResponse({ ok: true });
    return;
  }

  if (type === "ENGINE_STOP") {
    engine.stop("stopped_by_user");
    sendResponse({ ok: true });
    return;
  }

  if (type === "ENGINE_UPDATE_CONFIG") {
    engine.updateConfig((m.partial ?? {}) as DeepPartial<RefreshConfig>);
    sendResponse({ ok: true });
    return;
  }

  if (type === "ENGINE_GET_STATUS") {
    sendResponse(engine.getStatus());
    return;
  }
});
}
