import { MIN_INTERVAL_SECONDS, defaultStorageRoot } from "./constants";
import {
  SCHEMA_VERSION,
  type AutoClickMethod,
  type DetectionMode,
  type DetectionSource,
  type SchedulingMode,
  type StorageRoot,
} from "./types";

export function clampIntervalSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return MIN_INTERVAL_SECONDS;
  return Math.max(MIN_INTERVAL_SECONDS, Math.floor(seconds));
}

export function validateIntervalSeconds(
  seconds: number,
): { ok: true; value: number } | { ok: false; error: string } {
  if (!Number.isFinite(seconds)) return { ok: false, error: "Enter a number." };
  if (seconds < MIN_INTERVAL_SECONDS)
    return { ok: false, error: `Minimum is ${MIN_INTERVAL_SECONDS} seconds.` };
  if (seconds > 24 * 60 * 60) return { ok: false, error: "Please choose an interval under 24 hours." };
  return { ok: true, value: Math.floor(seconds) };
}

export function safeParseImportJson(
  jsonText: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    return { ok: true, value: parsed };
  } catch {
    return { ok: false, error: "Invalid JSON." };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function isTimeOfDay(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function sanitizeDataUrl(dataUrl: string): string | null {
  // Accept only data: audio/*;base64,.... Keep it conservative.
  if (!dataUrl.startsWith("data:")) return null;
  if (!/^data:audio\/(wav|x-wav|mpeg|mp3|ogg);base64,/i.test(dataUrl)) return null;
  // Basic size guard: ~300KB base64 payload (not exact).
  if (dataUrl.length > 420_000) return null;
  return dataUrl;
}

export function sanitizeRefreshDefaults(
  raw: unknown,
  fallback: StorageRoot["defaults"],
): StorageRoot["defaults"] {
  if (!isRecord(raw)) return fallback;

  const intervalSeconds = clampIntervalSeconds(asNumber(raw.intervalSeconds, fallback.intervalSeconds));
  const pauseOnInteraction = asBoolean(raw.pauseOnInteraction, fallback.pauseOnInteraction);
  const scrollRestore = asBoolean(raw.scrollRestore, fallback.scrollRestore);
  const scope = raw.scope === "domain" ? "domain" : "url";

  const badgeRaw = isRecord(raw.badge) ? raw.badge : {};
  const badge = {
    enabled: asBoolean(badgeRaw.enabled, fallback.badge?.enabled ?? false),
  };

  const advRaw = isRecord(raw.advanced) ? raw.advanced : {};
  const advFallback = fallback.advanced ?? { enabled: false };
  const enabled = asBoolean(advRaw.enabled, advFallback.enabled);
  const idleResumeDelaySeconds = clampInt(
    asNumber(advRaw.idleResumeDelaySeconds, advFallback.idleResumeDelaySeconds ?? 3),
    0,
    60,
  );

  const jitterRaw = isRecord(advRaw.jitter) ? advRaw.jitter : {};
  const jitterFallback = advFallback.jitter ?? { enabled: false, minSeconds: 5, maxSeconds: 5 };
  const jitterMin = clampIntervalSeconds(asNumber(jitterRaw.minSeconds, jitterFallback.minSeconds));
  const jitterMax = clampIntervalSeconds(asNumber(jitterRaw.maxSeconds, jitterFallback.maxSeconds));
  const jitter = {
    enabled: asBoolean(jitterRaw.enabled, jitterFallback.enabled),
    minSeconds: Math.min(jitterMin, jitterMax),
    maxSeconds: Math.max(jitterMin, jitterMax),
  };

  const stopRaw = isRecord(advRaw.stopAfter) ? advRaw.stopAfter : {};
  const stopFallback = advFallback.stopAfter ?? {};
  const stopAfterCount = clampInt(asNumber(stopRaw.count, asNumber(stopFallback.count, 0)), 0, 1_000_000);
  const stopAfterDuration = asNumber(stopRaw.durationMinutes, asNumber(stopFallback.durationMinutes, 0));
  const stopAfter = {
    count: stopAfterCount > 0 ? stopAfterCount : undefined,
    durationMinutes: stopAfterDuration > 0 ? stopAfterDuration : undefined,
  };

  const visRaw = isRecord(advRaw.visibility) ? advRaw.visibility : {};
  const visFallback = advFallback.visibility ?? { onlyIfActive: false, refreshInBackground: true };
  const visibility = {
    onlyIfActive: asBoolean(visRaw.onlyIfActive, Boolean(visFallback.onlyIfActive)),
    refreshInBackground: asBoolean(visRaw.refreshInBackground, visFallback.refreshInBackground ?? true),
  };

  const detRaw = isRecord(advRaw.detection) ? advRaw.detection : {};
  const detFallback = advFallback.detection ?? {
    enabled: false,
    keyword: "",
    mode: "present" as DetectionMode,
    source: "visibleText" as DetectionSource,
    caseSensitive: false,
    actions: {},
  };
  const actionsRaw = isRecord(detRaw.actions) ? detRaw.actions : {};
  const actionsFallback = detFallback.actions ?? {};
  const detMode: DetectionMode = detRaw.mode === "missing" ? "missing" : "present";
  const detSource: DetectionSource = detRaw.source === "html" ? "html" : "visibleText";
  const detection = {
    enabled: asBoolean(detRaw.enabled, detFallback.enabled),
    keyword: asString(detRaw.keyword, detFallback.keyword ?? ""),
    mode: detMode,
    source: detSource,
    caseSensitive: asBoolean(detRaw.caseSensitive, detFallback.caseSensitive ?? false),
    actions: {
      notify: asBoolean(actionsRaw.notify, Boolean(actionsFallback.notify)),
      playSound: asBoolean(actionsRaw.playSound, Boolean(actionsFallback.playSound)),
      showBanner: asBoolean(actionsRaw.showBanner, actionsFallback.showBanner ?? true),
      highlightMatch: asBoolean(actionsRaw.highlightMatch, Boolean(actionsFallback.highlightMatch)),
      focusTab: asBoolean(actionsRaw.focusTab, Boolean(actionsFallback.focusTab)),
      stopRefreshing: asBoolean(actionsRaw.stopRefreshing, Boolean(actionsFallback.stopRefreshing)),
      continueRefreshingAfterDetection: asBoolean(
        actionsRaw.continueRefreshingAfterDetection,
        Boolean(actionsFallback.continueRefreshingAfterDetection),
      ),
      autoClick: asBoolean(actionsRaw.autoClick, Boolean(actionsFallback.autoClick)),
    },
  };

  const acRaw = isRecord(advRaw.autoClick) ? advRaw.autoClick : {};
  const acFallback = advFallback.autoClick ?? { enabled: false, confirmed: false, method: "cssSelector" };
  const acMethod: AutoClickMethod = acRaw.method === "linkText" ? "linkText" : "cssSelector";
  const autoClick = {
    enabled: asBoolean(acRaw.enabled, Boolean(acFallback.enabled)),
    confirmed: asBoolean(acRaw.confirmed, Boolean(acFallback.confirmed)),
    method: acMethod,
    selector: asString(acRaw.selector, asString(acFallback.selector, "")),
    linkText: asString(acRaw.linkText, asString(acFallback.linkText, "")),
    openInNewTab: asBoolean(acRaw.openInNewTab, Boolean(acFallback.openInNewTab)),
    cooldownSeconds: clampInt(asNumber(acRaw.cooldownSeconds, asNumber(acFallback.cooldownSeconds, 30)), 0, 3600),
  };

  const schedRaw = isRecord(advRaw.scheduling) ? advRaw.scheduling : {};
  const schedFallback = advFallback.scheduling ?? { mode: "none" as SchedulingMode };
  const mode: SchedulingMode =
    schedRaw.mode === "delay" || schedRaw.mode === "timeOfDay" || schedRaw.mode === "none"
      ? schedRaw.mode
      : schedFallback.mode ?? "none";
  const startAfterMinutes = clampInt(asNumber(schedRaw.startAfterMinutes, asNumber(schedFallback.startAfterMinutes, 0)), 0, 7 * 24 * 60);
  const timeOfDay = asString(schedRaw.timeOfDay, asString(schedFallback.timeOfDay, ""));
  const scheduling = {
    mode,
    startAfterMinutes: mode === "delay" && startAfterMinutes > 0 ? startAfterMinutes : undefined,
    timeOfDay: mode === "timeOfDay" && isTimeOfDay(timeOfDay) ? timeOfDay : undefined,
  };

  const persRaw = isRecord(advRaw.persistence) ? advRaw.persistence : {};
  const persFallback = advFallback.persistence ?? {};
  const persistence = {
    rememberForDomain: asBoolean(persRaw.rememberForDomain, Boolean(persFallback.rememberForDomain)),
    autoResumeForDomain: asBoolean(persRaw.autoResumeForDomain, Boolean(persFallback.autoResumeForDomain)),
  };

  const hardReload = asBoolean(advRaw.hardReload, Boolean(advFallback.hardReload));

  const advanced = {
    enabled,
    idleResumeDelaySeconds,
    jitter,
    hardReload,
    stopAfter,
    visibility,
    detection,
    autoClick,
    scheduling,
    persistence,
  };

  return {
    intervalSeconds,
    pauseOnInteraction,
    scrollRestore,
    scope,
    badge,
    advanced,
  };
}

function coerceProfiles(raw: unknown, defaults: StorageRoot["defaults"]): StorageRoot["profiles"] {
  if (!Array.isArray(raw)) return [{ id: "default", name: "Default", config: defaults }];
  const profiles = raw
    .filter((p) => isRecord(p))
    .map((p) => {
      const id = asString(p.id, crypto.randomUUID());
      const name = asString(p.name, "Profile");
      const config = sanitizeRefreshDefaults(p.config, defaults);
      return { id, name, config };
    });

  // Ensure a default profile exists.
  if (!profiles.some((p) => p.id === "default")) {
    profiles.unshift({ id: "default", name: "Default", config: defaults });
  }
  return profiles;
}

function coerceDomainDefaults(raw: unknown, defaults: StorageRoot["defaults"]): StorageRoot["domainDefaults"] {
  if (!isRecord(raw)) return {};
  const out: StorageRoot["domainDefaults"] = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!k || typeof k !== "string") continue;
    out[k] = sanitizeRefreshDefaults(v, defaults);
  }
  return out;
}

export function migrateStorageRoot(raw: unknown): StorageRoot {
  const fallback = defaultStorageRoot();
  if (!isRecord(raw)) return fallback;

  const version = asNumber(raw.schemaVersion, 0);
  if (version > SCHEMA_VERSION) return fallback;

  const globalsRaw = isRecord(raw.globals) ? raw.globals : {};
  const globals = {
    advancedMode: asBoolean(globalsRaw.advancedMode, fallback.globals.advancedMode),
    theme:
      globalsRaw.theme === "light" || globalsRaw.theme === "dark" || globalsRaw.theme === "system"
        ? globalsRaw.theme
        : fallback.globals.theme,
    badgeEnabled: asBoolean(globalsRaw.badgeEnabled, fallback.globals.badgeEnabled),
    badgePreferenceSet: asBoolean(globalsRaw.badgePreferenceSet, fallback.globals.badgePreferenceSet),
    defaultProfileId: asString(globalsRaw.defaultProfileId, fallback.globals.defaultProfileId),
  };

  const defaults = sanitizeRefreshDefaults(raw.defaults, fallback.defaults);
  const profiles = coerceProfiles(raw.profiles, defaults);

  const domainDefaults = coerceDomainDefaults(raw.domainDefaults, defaults);

  const autoResumeRaw = isRecord(raw.autoResume) ? raw.autoResume : {};
  const autoResume = {
    enabled: asBoolean(autoResumeRaw.enabled, fallback.autoResume.enabled),
    domains: coerceDomainDefaults(autoResumeRaw.domains, defaults),
  };

  const soundsRaw = isRecord(raw.sounds) ? raw.sounds : {};
  const customRaw = isRecord(soundsRaw.customSound) ? soundsRaw.customSound : null;
  const customName = customRaw ? asString(customRaw.name, "") : "";
  const customDataUrl = customRaw ? asString(customRaw.dataUrl, "") : "";
  const sanitized = customDataUrl ? sanitizeDataUrl(customDataUrl) : null;
  const sounds = sanitized ? { customSound: { name: customName || "Custom sound", dataUrl: sanitized } } : {};

  return {
    schemaVersion: SCHEMA_VERSION,
    globals,
    defaults,
    profiles,
    domainDefaults,
    autoResume,
    sounds,
  };
}

export function validateImportStorageRoot(
  raw: unknown,
): { ok: true; value: StorageRoot } | { ok: false; error: string } {
  if (!isRecord(raw)) return { ok: false, error: "Invalid settings file (expected an object)." };
  const version = typeof raw.schemaVersion === "number" ? raw.schemaVersion : 0;
  if (version > SCHEMA_VERSION) {
    return {
      ok: false,
      error: "This settings file was created by a newer version of Smart Auto Refresh.",
    };
  }
  return { ok: true, value: migrateStorageRoot(raw) };
}
