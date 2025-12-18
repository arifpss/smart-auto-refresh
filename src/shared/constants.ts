import { SCHEMA_VERSION, type GlobalSettings, type RefreshDefaults, type StorageRoot } from "./types";

export const MIN_INTERVAL_SECONDS = 5;

export function defaultGlobals(): GlobalSettings {
  return {
    advancedMode: false,
    theme: "system",
    badgeEnabled: true,
    badgePreferenceSet: false,
    defaultProfileId: "default",
  };
}

export function defaultDefaults(): RefreshDefaults {
  return {
    intervalSeconds: 30,
    pauseOnInteraction: true,
    scrollRestore: true,
    scope: "url",
    badge: { enabled: false },
    advanced: {
      enabled: false,
      idleResumeDelaySeconds: 3,
      jitter: { enabled: false, minSeconds: 25, maxSeconds: 35 },
      hardReload: false,
      stopAfter: { count: undefined, durationMinutes: undefined },
      visibility: { onlyIfActive: false, refreshInBackground: true },
      detection: {
        enabled: false,
        keyword: "",
        mode: "present",
        source: "visibleText",
        caseSensitive: false,
        actions: {
          notify: false,
          playSound: false,
          showBanner: true,
          highlightMatch: false,
          focusTab: false,
          stopRefreshing: true,
          continueRefreshingAfterDetection: false,
          autoClick: false,
        },
      },
      autoClick: {
        enabled: false,
        confirmed: false,
        method: "cssSelector",
        selector: "",
        linkText: "",
        openInNewTab: false,
        cooldownSeconds: 30,
      },
      scheduling: {
        mode: "none",
        startAfterMinutes: undefined,
        timeOfDay: undefined,
      },
      persistence: {
        rememberForDomain: false,
        autoResumeForDomain: false,
      },
    },
  };
}

export function defaultStorageRoot(): StorageRoot {
  const defaults = defaultDefaults();
  return {
    schemaVersion: SCHEMA_VERSION,
    globals: defaultGlobals(),
    defaults,
    profiles: [
      {
        id: "default",
        name: "Default",
        config: defaults,
      },
    ],
    domainDefaults: {},
    autoResume: {
      enabled: false,
      domains: {},
    },
    sounds: {},
  };
}
