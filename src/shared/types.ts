export const SCHEMA_VERSION = 1 as const;

export type DeepPartial<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends Array<infer U>
    ? Array<DeepPartial<U>>
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export type ScopeMode = "url" | "domain";

export type ThemeMode = "system" | "light" | "dark";

export type VisibilityConfig = {
  onlyIfActive?: boolean;
  refreshInBackground?: boolean;
};

export type StopAfterConfig = {
  count?: number;
  durationMinutes?: number;
};

export type DetectionMode = "present" | "missing";
export type DetectionSource = "visibleText" | "html";

export type DetectionActions = {
  notify?: boolean;
  playSound?: boolean;
  showBanner?: boolean;
  highlightMatch?: boolean;
  focusTab?: boolean;
  stopRefreshing?: boolean;
  continueRefreshingAfterDetection?: boolean;
  autoClick?: boolean;
};

export type DetectionConfig = {
  enabled: boolean;
  keyword: string;
  mode: DetectionMode;
  source: DetectionSource;
  caseSensitive: boolean;
  actions: DetectionActions;
};

export type AutoClickMethod = "cssSelector" | "linkText";

export type AutoClickConfig = {
  enabled: boolean;
  confirmed: boolean;
  method: AutoClickMethod;
  selector?: string;
  linkText?: string;
  openInNewTab?: boolean;
  cooldownSeconds?: number;
};

export type JitterConfig = {
  enabled: boolean;
  minSeconds: number;
  maxSeconds: number;
};

export type SchedulingMode = "none" | "delay" | "timeOfDay";

export type SchedulingConfig = {
  mode: SchedulingMode;
  startAfterMinutes?: number;
  timeOfDay?: string; // "HH:MM" 24h local
};

export type PersistenceConfig = {
  rememberForDomain?: boolean;
  autoResumeForDomain?: boolean;
};

export type AdvancedConfig = {
  enabled: boolean;
  idleResumeDelaySeconds?: number;
  jitter?: JitterConfig;
  hardReload?: boolean;
  stopAfter?: StopAfterConfig;
  visibility?: VisibilityConfig;
  detection?: DetectionConfig;
  autoClick?: AutoClickConfig;
  scheduling?: SchedulingConfig;
  persistence?: PersistenceConfig;
};

export type BadgeConfig = {
  enabled: boolean;
};

export type RefreshConfig = {
  intervalSeconds: number;
  pauseOnInteraction: boolean;
  scrollRestore: boolean;
  scope: ScopeMode;
  scopeUrl: string;
  scopeDomain: string;
  badge?: BadgeConfig;
  advanced?: AdvancedConfig;
};

export type RefreshDefaults = Omit<RefreshConfig, "scopeUrl" | "scopeDomain">;

export type GlobalSettings = {
  advancedMode: boolean;
  theme: ThemeMode;
  badgeEnabled: boolean;
  badgePreferenceSet: boolean;
  defaultProfileId: string;
};

export type Profile = {
  id: string;
  name: string;
  config: RefreshDefaults;
};

export type DomainDefaults = Record<string, RefreshDefaults>;

export type SoundSettings = {
  customSound?: {
    name: string;
    dataUrl: string;
  };
};

export type AutoResumeSettings = {
  enabled: boolean;
  domains: DomainDefaults;
};

export type StorageRoot = {
  schemaVersion: typeof SCHEMA_VERSION;
  globals: GlobalSettings;
  defaults: RefreshDefaults;
  profiles: Profile[];
  domainDefaults: DomainDefaults;
  autoResume: AutoResumeSettings;
  sounds: SoundSettings;
};

export type StopReason =
  | "stopped_by_user"
  | "url_changed"
  | "stop_conditions_met"
  | "restricted";

export type EngineStatus = {
  running: boolean;
  remainingMs: number;
  effectiveIntervalSeconds: number;
  notice?: string;
  config?: RefreshConfig;
};

export type DetectionResult = {
  matched: boolean;
  keyword: string;
  mode: DetectionMode;
  source: DetectionSource;
  caseSensitive: boolean;
  reason?: string;
};

export type BackgroundRequest =
  | { type: "START"; tabId: number; config: RefreshConfig }
  | { type: "STOP"; tabId: number }
  | { type: "STATUS"; tabId: number }
  | { type: "UPDATE_CONFIG"; tabId: number; partial: DeepPartial<RefreshConfig> }
  | { type: "RESUME_ALL"; activeTab?: { tabId: number; url: string } }
  | { type: "REQUEST_PERMISSION"; kind: "notifications" }
  | { type: "REQUEST_PERMISSION"; kind: "hosts"; origins: string[] }
  | { type: "EXPORT_JSON" }
  | { type: "IMPORT_JSON"; jsonText: string }
  | { type: "FOCUS_TAB"; tabId: number }
  | { type: "HARD_RELOAD"; tabId: number }
  // Options UI helpers
  | { type: "GET_GLOBALS" }
  | { type: "SET_GLOBALS"; patch: Partial<GlobalSettings> }
  | { type: "SET_DEFAULTS"; patch: DeepPartial<RefreshDefaults> }
  | { type: "ADD_PROFILE"; name: string }
  | { type: "UPDATE_PROFILE"; profileId: string; patch: Partial<Pick<Profile, "name">> }
  | { type: "SET_PROFILE_CONFIG"; profileId: string; config: RefreshDefaults }
  | { type: "DUPLICATE_PROFILE"; profileId: string }
  | { type: "DELETE_PROFILE"; profileId: string }
  | { type: "SET_DOMAIN_DEFAULT"; domain: string; config: RefreshDefaults }
  | { type: "DELETE_DOMAIN_DEFAULT"; domain: string }
  | { type: "SET_AUTO_RESUME_ENABLED"; enabled: boolean }
  | { type: "SET_AUTO_RESUME_DOMAIN"; domain: string; enabled: boolean }
  | { type: "SET_CUSTOM_SOUND"; name: string; dataUrl: string }
  | { type: "CLEAR_CUSTOM_SOUND" }
  | { type: "HAS_NOTIFICATIONS_PERMISSION" };

export type BackgroundResponse<T extends BackgroundRequest> = T extends { type: "STATUS" }
  ? EngineStatus
  : T extends { type: "RESUME_ALL" }
    ? { ok: true; resumedCount: number; skippedCount: number }
  : T extends { type: "GET_GLOBALS" }
    ? StorageRoot
  : T extends { type: "HAS_NOTIFICATIONS_PERMISSION" }
      ? { enabled: boolean }
      : T extends { type: "REQUEST_PERMISSION" }
        ? { granted: boolean }
        : T extends { type: "EXPORT_JSON" }
          ? { version: number; json: string }
          : T extends { type: "IMPORT_JSON" }
            ? { ok: boolean; error?: string }
            : { ok: true };

export type ContentToBackgroundMessage =
  | { type: "BADGE_SET"; tabId: number; text: string }
  | { type: "BADGE_CLEAR"; tabId: number }
  | { type: "ENGINE_STOPPED"; tabId: number; reason: StopReason }
  | { type: "HARD_RELOAD_REQUEST"; tabId: number }
  | { type: "FOCUS_TAB_REQUEST"; tabId: number }
  | { type: "NOTIFY_REQUEST"; tabId: number; title: string; message: string }
  | { type: "OPEN_URL_REQUEST"; tabId: number; url: string };
