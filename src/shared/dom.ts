import type { DeepPartial, RefreshConfig, RefreshDefaults } from "./types";

export function isRestrictedUrl(url: string): { restricted: boolean; reason: string } {
  if (!url) return { restricted: true, reason: "This page doesn’t expose a normal URL." };
  const lower = url.toLowerCase();
  if (lower.startsWith("chrome://")) {
    return { restricted: true, reason: "Chrome pages (chrome://) don’t allow extensions to run." };
  }
  if (lower.startsWith("chrome-extension://")) {
    return { restricted: true, reason: "Extensions can’t run on other extension pages." };
  }
  if (lower.startsWith("https://chrome.google.com/webstore")) {
    return { restricted: true, reason: "Chrome Web Store pages don’t allow extensions to run." };
  }
  if (lower.startsWith("https://chromewebstore.google.com/")) {
    return { restricted: true, reason: "Chrome Web Store pages don’t allow extensions to run." };
  }
  return { restricted: false, reason: "" };
}

export function normalizeUrlScope(url: string): { scopeUrl: string; scopeDomain: string } {
  try {
    const u = new URL(url);
    return { scopeUrl: u.toString(), scopeDomain: u.hostname };
  } catch {
    return { scopeUrl: url, scopeDomain: "" };
  }
}

function mergeAdvanced(
  base: RefreshConfig["advanced"] | undefined,
  patch: DeepPartial<NonNullable<RefreshConfig["advanced"]>> | undefined,
): NonNullable<RefreshConfig["advanced"]> {
  const baseAdv = base ?? { enabled: false };
  const patchAdv = patch ?? {};

  const next: NonNullable<RefreshConfig["advanced"]> = {
    enabled: patchAdv.enabled ?? baseAdv.enabled,
    idleResumeDelaySeconds: patchAdv.idleResumeDelaySeconds ?? baseAdv.idleResumeDelaySeconds,
    hardReload: patchAdv.hardReload ?? baseAdv.hardReload,
    stopAfter: { ...(baseAdv.stopAfter ?? {}), ...(patchAdv.stopAfter ?? {}) },
    visibility: { ...(baseAdv.visibility ?? {}), ...(patchAdv.visibility ?? {}) },
    persistence: { ...(baseAdv.persistence ?? {}), ...(patchAdv.persistence ?? {}) },
  };

  if (baseAdv.jitter || patchAdv.jitter) {
    const baseJitter = baseAdv.jitter ?? { enabled: false, minSeconds: 5, maxSeconds: 5 };
    const patchJitter = patchAdv.jitter ?? {};
    next.jitter = {
      enabled: patchJitter.enabled ?? baseJitter.enabled,
      minSeconds: patchJitter.minSeconds ?? baseJitter.minSeconds,
      maxSeconds: patchJitter.maxSeconds ?? baseJitter.maxSeconds,
    };
  }

  if (baseAdv.detection || patchAdv.detection) {
    const baseDet = baseAdv.detection ?? {
      enabled: false,
      keyword: "",
      mode: "present" as const,
      source: "visibleText" as const,
      caseSensitive: false,
      actions: {},
    };
    const patchDet = patchAdv.detection ?? {};
    next.detection = {
      enabled: patchDet.enabled ?? baseDet.enabled,
      keyword: patchDet.keyword ?? baseDet.keyword,
      mode: patchDet.mode ?? baseDet.mode,
      source: patchDet.source ?? baseDet.source,
      caseSensitive: patchDet.caseSensitive ?? baseDet.caseSensitive,
      actions: { ...(baseDet.actions ?? {}), ...(patchDet.actions ?? {}) },
    };
  }

  if (baseAdv.autoClick || patchAdv.autoClick) {
    const baseAc = baseAdv.autoClick ?? {
      enabled: false,
      confirmed: false,
      method: "cssSelector" as const,
    };
    const patchAc = patchAdv.autoClick ?? {};
    next.autoClick = {
      enabled: patchAc.enabled ?? baseAc.enabled,
      confirmed: patchAc.confirmed ?? baseAc.confirmed,
      method: patchAc.method ?? baseAc.method,
      selector: patchAc.selector ?? baseAc.selector,
      linkText: patchAc.linkText ?? baseAc.linkText,
      openInNewTab: patchAc.openInNewTab ?? baseAc.openInNewTab,
      cooldownSeconds: patchAc.cooldownSeconds ?? baseAc.cooldownSeconds,
    };
  }

  if (baseAdv.scheduling || patchAdv.scheduling) {
    const baseSched = baseAdv.scheduling ?? { mode: "none" as const };
    const patchSched = patchAdv.scheduling ?? {};
    next.scheduling = {
      mode: patchSched.mode ?? baseSched.mode,
      startAfterMinutes: patchSched.startAfterMinutes ?? baseSched.startAfterMinutes,
      timeOfDay: patchSched.timeOfDay ?? baseSched.timeOfDay,
    };
  }

  return next;
}

export function mergeRefreshConfig(
  base: RefreshConfig,
  patch: DeepPartial<RefreshConfig>,
): RefreshConfig {
  const next: RefreshConfig = { ...base };

  if (patch.intervalSeconds !== undefined) next.intervalSeconds = patch.intervalSeconds;
  if (patch.pauseOnInteraction !== undefined)
    next.pauseOnInteraction = patch.pauseOnInteraction;
  if (patch.scrollRestore !== undefined) next.scrollRestore = patch.scrollRestore;
  if (patch.scope !== undefined) next.scope = patch.scope;
  if (patch.scopeUrl !== undefined) next.scopeUrl = patch.scopeUrl;
  if (patch.scopeDomain !== undefined) next.scopeDomain = patch.scopeDomain;

  const badgeEnabled = patch.badge?.enabled ?? base.badge?.enabled;
  if (badgeEnabled !== undefined || base.badge) {
    next.badge = { enabled: badgeEnabled ?? base.badge?.enabled ?? false };
  }

  if (base.advanced || patch.advanced) {
    next.advanced = mergeAdvanced(
      base.advanced,
      patch.advanced as DeepPartial<NonNullable<RefreshConfig["advanced"]>>,
    );
  }

  return next;
}

export function mergeRefreshDefaults(
  base: RefreshDefaults,
  patch: DeepPartial<RefreshDefaults>,
): RefreshDefaults {
  const next: RefreshDefaults = { ...base };

  if (patch.intervalSeconds !== undefined) next.intervalSeconds = patch.intervalSeconds;
  if (patch.pauseOnInteraction !== undefined)
    next.pauseOnInteraction = patch.pauseOnInteraction;
  if (patch.scrollRestore !== undefined) next.scrollRestore = patch.scrollRestore;
  if (patch.scope !== undefined) next.scope = patch.scope;

  const badgeEnabled = patch.badge?.enabled ?? base.badge?.enabled;
  if (badgeEnabled !== undefined || base.badge) {
    next.badge = { enabled: badgeEnabled ?? base.badge?.enabled ?? false };
  }

  if (base.advanced || patch.advanced) {
    next.advanced = mergeAdvanced(
      base.advanced,
      patch.advanced as DeepPartial<NonNullable<RefreshConfig["advanced"]>>,
    );
  }

  return next;
}
