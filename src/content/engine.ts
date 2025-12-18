import { detectKeyword } from "./detect";
import { createBanner } from "./banner";
import { createInteractionTracker } from "./interact";
import { restoreScrollIfNeeded, saveScrollForReload } from "./scroll";
import { findFirstVisibleMatch, flashOutline } from "./highlight";
import {
  type DetectionResult,
  type EngineStatus,
  type DeepPartial,
  type RefreshConfig,
  type StopReason,
} from "../shared/types";
import { clampIntervalSeconds } from "../shared/validators";
import { nextTimeOfDayMs } from "../shared/time";
import { mergeRefreshConfig } from "../shared/dom";

export type EngineHost = {
  nowMs(): number;
  getVisibility(): DocumentVisibilityState;
  setBadge(tabId: number, text: string): void;
  clearBadge(tabId: number): void;
  hardReload(tabId: number): void;
  focusTab(tabId: number): void;
  notify(tabId: number, title: string, message: string): void;
  openUrl(tabId: number, url: string): void;
  engineStopped(reason: StopReason): void;
};

type StartArgs = {
  tabId: number;
  config: RefreshConfig;
  resume: boolean;
};

type RuntimeState = {
  running: boolean;
  tabId: number;
  config: RefreshConfig;
  nextRefreshAtMs: number;
  lastTickAtMs: number;
  lastBadgeText?: string;
  notice?: string;
  lastDetectionSignature?: string;
  lastAutoClickAtMs?: number;
};

const SESSION_KEY = "__smart_auto_refresh_state__";

function loadSessionState(): Partial<Pick<RuntimeState, "nextRefreshAtMs">> & {
  startedAtMs?: number;
  refreshCount?: number;
  currentIntervalSeconds?: number;
} {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as {
      nextRefreshAtMs?: number;
      startedAtMs?: number;
      refreshCount?: number;
      currentIntervalSeconds?: number;
    };
    return parsed ?? {};
  } catch {
    return {};
  }
}

function saveSessionState(state: {
  nextRefreshAtMs: number;
  startedAtMs: number;
  refreshCount: number;
  currentIntervalSeconds: number;
}) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
}

function clearSessionState() {
  sessionStorage.removeItem(SESSION_KEY);
}

export function createEngine(host: EngineHost) {
  const banner = createBanner();
  const interaction = createInteractionTracker(() => host.nowMs());

  let state: RuntimeState | null = null;
  let timer: number | null = null;

  let cachedSoundUrl: string | null | undefined;

  async function getSoundUrl(): Promise<string> {
    if (cachedSoundUrl !== undefined && cachedSoundUrl !== null) return cachedSoundUrl;
    if (cachedSoundUrl === null) return chrome.runtime.getURL("assets/sounds/alert.wav");

    try {
      const res = await chrome.storage.local.get("smartAutoRefresh");
      const root = res.smartAutoRefresh as { sounds?: { customSound?: { dataUrl?: string } } } | undefined;
      const url = root?.sounds?.customSound?.dataUrl;
      if (typeof url === "string" && url.startsWith("data:")) {
        cachedSoundUrl = url;
        return url;
      }
    } catch {
      // ignore
    }
    cachedSoundUrl = null;
    return chrome.runtime.getURL("assets/sounds/alert.wav");
  }

  async function playSound(): Promise<void> {
    try {
      const url = await getSoundUrl();
      const audio = new Audio(url);
      audio.volume = 1;
      await audio.play();
    } catch {
      // Autoplay restrictions may block this on some sites.
    }
  }

  function computeEffectiveIntervalSeconds(config: RefreshConfig): number {
    const base = clampIntervalSeconds(config.intervalSeconds);
    if (!config.advanced?.enabled) return base;
    const jitter = config.advanced.jitter;
    if (!jitter?.enabled) return base;
    const min = Math.max(1, Math.floor(jitter.minSeconds));
    const max = Math.max(min, Math.floor(jitter.maxSeconds));
    const pick = min + Math.floor(Math.random() * (max - min + 1));
    return clampIntervalSeconds(pick);
  }

  function shouldPause(nowMs: number, config: RefreshConfig): boolean {
    if (config.pauseOnInteraction && interaction.isActive()) return true;
    if (config.advanced?.enabled) {
      const onlyIfActive = Boolean(config.advanced.visibility?.onlyIfActive);
      const refreshInBackground = config.advanced.visibility?.refreshInBackground ?? true;
      const hidden = host.getVisibility() === "hidden";
      if (onlyIfActive && hidden) return true;
      if (!refreshInBackground && hidden) return true;
    }
    return false;
  }

  function updateBadge(nowMs: number) {
    if (!state) return;
    const badgeEnabled = state.config.badge?.enabled ?? false;
    if (!badgeEnabled) {
      host.clearBadge(state.tabId);
      state.lastBadgeText = undefined;
      return;
    }
    const seconds = Math.max(0, Math.ceil((state.nextRefreshAtMs - nowMs) / 1000));
    const text = seconds >= 100 ? "99+" : String(seconds);
    if (text !== state.lastBadgeText) {
      state.lastBadgeText = text;
      host.setBadge(state.tabId, text);
    }
  }

  function stop(reason: StopReason) {
    if (!state) return;
    state.running = false;
    state.notice =
      reason === "url_changed"
        ? "Stopped: URL changed (scope is “This URL”)."
        : reason === "stop_conditions_met"
          ? "Stopped: stop condition met."
          : reason === "stopped_by_user"
            ? ""
            : reason === "restricted"
              ? "Stopped: can’t run on this page."
              : "";
    if (timer) window.clearTimeout(timer);
    timer = null;
    host.clearBadge(state.tabId);
    clearSessionState();
    host.engineStopped(reason);
  }

  function maybeRunDetection(config: RefreshConfig): DetectionResult | null {
    if (!config.advanced?.enabled) return null;
    const d = config.advanced.detection;
    if (!d?.enabled) return null;
    if (!d.keyword || !d.keyword.trim()) return null;
    return detectKeyword(d);
  }

  function scheduleTick() {
    if (!state) return;
    if (!state.running) return;
    timer = window.setTimeout(() => {
      void tick();
    }, 250);
  }

  async function tick() {
    if (!state) return;
    if (!state.running) return;

    const nowMs = host.nowMs();
    const delta = nowMs - state.lastTickAtMs;
    state.lastTickAtMs = nowMs;

    if (state.config.scope === "url" && location.href !== state.config.scopeUrl) {
      stop("url_changed");
      return;
    }

    if (shouldPause(nowMs, state.config)) {
      state.nextRefreshAtMs += delta;
      updateBadge(nowMs);
      scheduleTick();
      return;
    }

    const remainingMs = state.nextRefreshAtMs - nowMs;
    if (remainingMs > 0) {
      updateBadge(nowMs);
      scheduleTick();
      return;
    }

    const session = loadSessionState();
    const startedAtMs = session.startedAtMs ?? nowMs;
    const refreshCount = session.refreshCount ?? 0;

    if (state.config.advanced?.enabled) {
      const stopAfter = state.config.advanced.stopAfter;
      if (stopAfter?.count && refreshCount >= stopAfter.count) {
        stop("stop_conditions_met");
        return;
      }
      if (stopAfter?.durationMinutes) {
        const elapsed = (nowMs - startedAtMs) / 60000;
        if (elapsed >= stopAfter.durationMinutes) {
          stop("stop_conditions_met");
          return;
        }
      }
    }

    const detection = maybeRunDetection(state.config);
    if (detection && !detection.matched) {
      state.lastDetectionSignature = undefined;
    }

    if (detection?.matched) {
      const signature = `${location.href}|${detection.mode}|${detection.keyword}`;
      const isNew = state.lastDetectionSignature !== signature;
      state.lastDetectionSignature = signature;

      const actions = state.config.advanced?.detection?.actions;
      const title = "Smart Auto Refresh";
      const message = `"${detection.keyword}" ${detection.mode === "present" ? "found" : "missing"}`;

      if (actions?.showBanner ?? true) {
        banner.show({
          title: "Keyword condition met",
          message,
          action:
            detection.mode === "present" && detection.source === "visibleText"
              ? {
                  label: "Scroll to match",
                  onClick: () => {
                    const el = findFirstVisibleMatch(detection.keyword, detection.caseSensitive);
                    if (el) {
                      el.scrollIntoView({ behavior: "smooth", block: "center" });
                      flashOutline(el);
                    }
                  },
                }
              : undefined,
        });
      }

      if (actions?.highlightMatch && detection.mode === "present" && detection.source === "visibleText") {
        const el = findFirstVisibleMatch(detection.keyword, detection.caseSensitive);
        if (el) flashOutline(el);
      }

      if (actions?.notify) host.notify(state.tabId, title, message);
      if (actions?.playSound) await playSound();

      if (actions?.focusTab) host.focusTab(state.tabId);
      if (actions?.stopRefreshing || !actions?.continueRefreshingAfterDetection) {
        stop("stop_conditions_met");
        return;
      }

      if (actions?.autoClick && isNew) {
        // Auto-click is safety gated in config.
        const ac = state.config.advanced?.autoClick;
        if (ac?.enabled && ac.confirmed) {
          const cooldownMs = Math.max(0, (ac.cooldownSeconds ?? 30) * 1000);
          if (!state.lastAutoClickAtMs || nowMs - state.lastAutoClickAtMs > cooldownMs) {
            state.lastAutoClickAtMs = nowMs;
            try {
              if (ac.method === "cssSelector" && ac.selector) {
                const el = document.querySelector<HTMLElement>(ac.selector);
                el?.click();
              } else if (ac.method === "linkText" && ac.linkText) {
                const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("a"));
                const link = links.find((a) => (a.textContent ?? "").includes(ac.linkText ?? ""));
                if (link) {
                  if (ac.openInNewTab) {
                    host.openUrl(state.tabId, link.href);
                  } else {
                    link.click();
                  }
                }
              }
            } catch {
              // ignore click errors
            }
          }
        }
      }
    }

    if (state.config.scrollRestore) {
      saveScrollForReload();
    }

    const nextIntervalSeconds = computeEffectiveIntervalSeconds(state.config);
    saveSessionState({
      nextRefreshAtMs: nowMs + nextIntervalSeconds * 1000,
      startedAtMs,
      refreshCount: refreshCount + 1,
      currentIntervalSeconds: nextIntervalSeconds,
    });

    if (state.config.advanced?.enabled && state.config.advanced.hardReload) {
      host.hardReload(state.tabId);
      return;
    }
    location.reload();
  }

  function start(args: StartArgs) {
    restoreScrollIfNeeded();
    interaction.install(args.config.advanced?.idleResumeDelaySeconds ?? 3);

    const nowMs = host.nowMs();
    const session = loadSessionState();

    if (!args.resume) {
      clearSessionState();
    }

    let nextRefreshAtMs = args.resume && session.nextRefreshAtMs ? session.nextRefreshAtMs : 0;
    let currentIntervalSeconds =
      args.resume && session.currentIntervalSeconds
        ? session.currentIntervalSeconds
        : clampIntervalSeconds(args.config.intervalSeconds);

    if (!nextRefreshAtMs) {
      if (args.config.advanced?.enabled) {
        const sched = args.config.advanced.scheduling;
        if (sched?.mode === "delay" && sched.startAfterMinutes) {
          nextRefreshAtMs = nowMs + sched.startAfterMinutes * 60_000;
        } else if (sched?.mode === "timeOfDay" && sched.timeOfDay) {
          const t = nextTimeOfDayMs(sched.timeOfDay, nowMs);
          if (t) nextRefreshAtMs = t;
        }
      }

      if (!nextRefreshAtMs) {
        currentIntervalSeconds = computeEffectiveIntervalSeconds(args.config);
        nextRefreshAtMs = nowMs + currentIntervalSeconds * 1000;
      } else {
        currentIntervalSeconds = Math.max(0, Math.ceil((nextRefreshAtMs - nowMs) / 1000));
      }
    }

    const startedAtMs = args.resume ? (session.startedAtMs ?? nowMs) : nowMs;
    const refreshCount = args.resume ? (session.refreshCount ?? 0) : 0;

    saveSessionState({ nextRefreshAtMs, startedAtMs, refreshCount, currentIntervalSeconds });

    state = {
      running: true,
      tabId: args.tabId,
      config: args.config,
      nextRefreshAtMs,
      lastTickAtMs: nowMs,
      notice: args.resume ? "Resumed" : undefined,
    };

    banner.hide();
    scheduleTick();
  }

  function updateConfig(partial: DeepPartial<RefreshConfig>) {
    if (!state) return;
    state.config = mergeRefreshConfig(state.config, partial);
  }

  function getStatus(): EngineStatus {
    if (!state) {
      return { running: false, remainingMs: 0, effectiveIntervalSeconds: 0 };
    }
    const nowMs = host.nowMs();
    const remainingMs = Math.max(0, state.nextRefreshAtMs - nowMs);
    const session = loadSessionState();
    return {
      running: state.running,
      remainingMs,
      effectiveIntervalSeconds:
        session.currentIntervalSeconds ?? clampIntervalSeconds(state.config.intervalSeconds),
      notice: state.notice,
    };
  }

  return { start, stop, updateConfig, getStatus };
}
