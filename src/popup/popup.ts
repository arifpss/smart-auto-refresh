import { isRestrictedUrl, mergeRefreshDefaults, normalizeUrlScope } from "../shared/dom";
import { formatDuration, formatInterval } from "../shared/time";
import {
  type BackgroundRequest,
  type BackgroundResponse,
  type EngineStatus,
  type RefreshDefaults,
  type RefreshConfig,
  type ScopeMode,
  type StorageRoot,
  type ThemeMode,
} from "../shared/types";
import { clampIntervalSeconds, validateIntervalSeconds } from "../shared/validators";

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
}

async function sendToBackground<T extends BackgroundRequest>(
  msg: T,
): Promise<BackgroundResponse<T>> {
  return chrome.runtime.sendMessage(msg);
}

function setText(id: string, text: string) {
  $(id).textContent = text;
}

function setHidden(id: string, hidden: boolean) {
  $(id).classList.toggle("hidden", hidden);
}

function setPill(running: boolean) {
  const pill = $("statusPill");
  pill.textContent = running ? "Running" : "Stopped";
  pill.classList.toggle("pill--running", running);
  pill.classList.toggle("pill--stopped", !running);
}

function setScopeButtons(scope: ScopeMode) {
  $("scopeUrl").setAttribute("data-active", scope === "url" ? "true" : "false");
  $("scopeDomain").setAttribute("data-active", scope === "domain" ? "true" : "false");
}

function setPresetActive(seconds: number) {
  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
    btn.setAttribute("data-active", btn.dataset.preset === String(seconds) ? "true" : "false");
  });
}

function showIntervalError(msg: string) {
  setText("intervalError", msg);
}

function clearIntervalError() {
  showIntervalError("");
}

function renderStatus(status: EngineStatus | null) {
  if (!status) {
    setPill(false);
    setText("countdown", "—");
    setText("currentInterval", "—");
    return;
  }

  setPill(status.running);
  setText("currentInterval", formatInterval(status.effectiveIntervalSeconds));
  setText("countdown", status.running ? formatDuration(status.remainingMs) : "—");
  setText("notice", status.notice ?? "");
}

async function getActiveTab(): Promise<chrome.tabs.Tab> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tabs[0] || typeof tabs[0].id !== "number") throw new Error("No active tab found");
  return tabs[0];
}

function applyTheme(theme: ThemeMode) {
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

function originsForDomain(domain: string): string[] {
  return [`https://${domain}/*`, `http://${domain}/*`];
}

function cloneDefaults(d: RefreshDefaults): RefreshDefaults {
  return structuredClone(d);
}

function defaultsFromConfig(config: RefreshConfig): RefreshDefaults {
  const { ...rest } = config;
  // Strip runtime-only fields.
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (rest as Record<string, unknown>).scopeUrl;
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete (rest as Record<string, unknown>).scopeDomain;
  return rest as RefreshDefaults;
}

function forceAdvancedEnabled(draft: RefreshDefaults, advancedMode: boolean): RefreshDefaults {
  const adv = draft.advanced ?? { enabled: false };
  return { ...draft, advanced: { ...adv, enabled: advancedMode } };
}

function buildConfigForTab(
  draft: RefreshDefaults,
  root: StorageRoot,
  tabUrl: string,
): RefreshConfig {
  const { scopeUrl, scopeDomain } = normalizeUrlScope(tabUrl);
  const merged = forceAdvancedEnabled(draft, root.globals.advancedMode);
  const badge = { enabled: root.globals.badgeEnabled };
  return { ...merged, intervalSeconds: clampIntervalSeconds(merged.intervalSeconds), badge, scopeUrl, scopeDomain };
}

function computeBaseDefaults(root: StorageRoot, hostname: string): RefreshDefaults {
  const domain = root.domainDefaults[hostname];
  if (domain) return domain;
  const profile = root.profiles.find((p) => p.id === root.globals.defaultProfileId);
  return profile?.config ?? root.defaults;
}

async function main() {
  const tab = await getActiveTab();
  const url = tab.url ?? "";
  const tabId = tab.id as number;
  const helpUrl = chrome.runtime.getURL("home.html#troubleshooting");
  const optionalHostPermissions = (
    chrome.runtime.getManifest() as unknown as { optional_host_permissions?: unknown }
  ).optional_host_permissions;
  const hostPermissionsSupported =
    Array.isArray(optionalHostPermissions) && optionalHostPermissions.length > 0;

  const restricted = isRestrictedUrl(url);
  if (restricted.restricted) {
    setHidden("app", true);
    setHidden("restricted", false);
    setText("restrictedReason", restricted.reason);
    $("restrictedOpenHelp").addEventListener("click", () => {
      void chrome.tabs.create({ url: helpUrl });
    });
    return;
  }

  let root = await sendToBackground({ type: "GET_GLOBALS" });
  applyTheme(root.globals.theme);

  const hostname = normalizeUrlScope(url).scopeDomain;
  let draft = cloneDefaults(computeBaseDefaults(root, hostname));
  draft = forceAdvancedEnabled(draft, root.globals.advancedMode);
  draft = mergeRefreshDefaults(draft, { badge: { enabled: root.globals.badgeEnabled } });

  setScopeButtons(draft.scope);
  setPresetActive(draft.intervalSeconds);
  (document.getElementById("customSeconds") as HTMLInputElement).value = String(draft.intervalSeconds);
  (document.getElementById("pauseOnInteraction") as HTMLInputElement).checked = draft.pauseOnInteraction;
  (document.getElementById("scrollRestore") as HTMLInputElement).checked = draft.scrollRestore;

  setHidden("advancedSection", !root.globals.advancedMode);

  $("scopeUrl").addEventListener("click", () => {
    draft.scope = "url";
    setScopeButtons(draft.scope);
    void scheduleConfigUpdate();
  });
  $("scopeDomain").addEventListener("click", () => {
    draft.scope = "domain";
    setScopeButtons(draft.scope);
    void scheduleConfigUpdate();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const seconds = Number(btn.dataset.preset);
      draft.intervalSeconds = seconds;
      (document.getElementById("customSeconds") as HTMLInputElement).value = String(seconds);
      setPresetActive(seconds);
      clearIntervalError();
      void scheduleConfigUpdate();
    });
  });

  $("customSeconds").addEventListener("input", () => {
    const value = Number((document.getElementById("customSeconds") as HTMLInputElement).value);
    draft.intervalSeconds = value;
    setPresetActive(value);
    void scheduleConfigUpdate();
  });

  $("pauseOnInteraction").addEventListener("change", () => {
    draft.pauseOnInteraction = (document.getElementById("pauseOnInteraction") as HTMLInputElement).checked;
    void scheduleConfigUpdate();
  });
  $("scrollRestore").addEventListener("change", () => {
    draft.scrollRestore = (document.getElementById("scrollRestore") as HTMLInputElement).checked;
    void scheduleConfigUpdate();
  });

  $("openSettings").addEventListener("click", () => chrome.runtime.openOptionsPage());
  $("openHelp").addEventListener("click", () => {
    void chrome.tabs.create({ url: helpUrl });
  });

  async function updateResumeAllVisibility() {
    const btn = document.getElementById("resumeAll") as HTMLButtonElement | null;
    if (!btn) return;
    if (!hostPermissionsSupported) {
      btn.classList.add("hidden");
      return;
    }
    if (!root.globals.advancedMode || !root.autoResume.enabled) {
      btn.classList.add("hidden");
      return;
    }
    const domains = Object.keys(root.autoResume.domains);
    if (!domains.length) {
      btn.classList.add("hidden");
      return;
    }

    try {
      const all = await chrome.permissions.getAll();
      const granted = new Set(all.origins ?? []);
      const needs = domains.flatMap(originsForDomain);
      const missing = needs.some((o) => !granted.has(o));
      btn.classList.toggle("hidden", !missing);
    } catch {
      btn.classList.remove("hidden");
    }
  }

  void updateResumeAllVisibility();

  $("resumeAll").addEventListener("click", async () => {
    try {
      const res = await sendToBackground({
        type: "RESUME_ALL",
        activeTab: { tabId, url },
      });
      setNotice(`Resumed ${res.resumedCount} tab(s).`);
    } catch {
      setNotice("Couldn’t resume. Check Settings → Auto-Resume permissions.");
    }
  });

  const noticeEl = $("notice");
  function setNotice(message: string) {
    noticeEl.textContent = message;
  }

  let running = false;
  let updateTimer: number | null = null;

  function scheduleConfigUpdate() {
    if (!running) return;
    if (updateTimer) window.clearTimeout(updateTimer);
    updateTimer = window.setTimeout(() => {
      void (async () => {
        try {
          const config = buildConfigForTab(draft, root, url);
          await sendToBackground({ type: "UPDATE_CONFIG", tabId, partial: config });
        } catch {
          // ignore
        }
      })();
    }, 180);
  }

  function renderAdvancedUi() {
    if (!root.globals.advancedMode) return;
    const body = $("advancedBody");
    const autoResumeDisabledAttr = hostPermissionsSupported ? "" : "disabled";
    const autoResumeHelp = hostPermissionsSupported
      ? "Auto-resume also needs optional site permissions. Configure in Settings."
      : "Auto-resume on startup is disabled in this build (no site access permissions).";
    body.innerHTML = `
      <div class="row row--wrap">
        <div class="label">Timing</div>
        <label class="toggle"><input id="advHardReload" type="checkbox" /><span>Hard refresh (bypass cache)</span></label>
        <label class="toggle"><input id="advJitterEnabled" type="checkbox" /><span>Randomize interval (jitter)</span></label>
        <div class="row">
          <label class="field field--inline">
            <span class="field__label">Min (sec)</span>
            <input id="advJitterMin" class="field__input" type="number" min="5" step="1" />
          </label>
          <label class="field field--inline">
            <span class="field__label">Max (sec)</span>
            <input id="advJitterMax" class="field__input" type="number" min="5" step="1" />
          </label>
        </div>
        <label class="field">
          <span class="field__label">Idle resume delay (seconds)</span>
          <input id="advIdleDelay" class="field__input" type="number" min="0" step="1" />
        </label>
      </div>

      <div class="row row--wrap">
        <div class="label">Stop conditions</div>
        <label class="field">
          <span class="field__label">Stop after N refreshes (blank = off)</span>
          <input id="advStopCount" class="field__input" type="number" min="1" step="1" />
        </label>
        <label class="field">
          <span class="field__label">Stop after duration (minutes, blank = off)</span>
          <input id="advStopMinutes" class="field__input" type="number" min="1" step="1" />
        </label>
      </div>

      <div class="row row--wrap">
        <div class="label">Visibility</div>
        <label class="toggle"><input id="advOnlyIfActive" type="checkbox" /><span>Refresh only when tab is active</span></label>
        <label class="toggle"><input id="advRefreshInBackground" type="checkbox" /><span>Refresh even in background</span></label>
        <div class="help">Chrome may throttle background tabs. Expect longer actual intervals.</div>
      </div>

      <div class="row row--wrap">
        <div class="label">Keyword detection</div>
        <label class="toggle"><input id="advDetectEnabled" type="checkbox" /><span>Enable detection</span></label>
        <label class="field">
          <span class="field__label">Keyword</span>
          <input id="advKeyword" class="field__input" type="text" placeholder="e.g. In stock" />
        </label>
        <div class="row">
          <label class="field field--inline">
            <span class="field__label">Mode</span>
            <select id="advDetectMode" class="field__input">
              <option value="present">Keyword present</option>
              <option value="missing">Keyword missing</option>
            </select>
          </label>
          <label class="field field--inline">
            <span class="field__label">Scope</span>
            <select id="advDetectSource" class="field__input">
              <option value="visibleText">Visible text</option>
              <option value="html">HTML source</option>
            </select>
          </label>
        </div>
        <label class="toggle"><input id="advCaseSensitive" type="checkbox" /><span>Case sensitive</span></label>
        <label class="toggle"><input id="advContinue" type="checkbox" /><span>Continue refreshing after detection</span></label>

        <div class="help">Actions when condition is met:</div>
        <div class="row row--wrap">
          <label class="toggle"><input id="advActionBanner" type="checkbox" /><span>Banner</span></label>
          <label class="toggle"><input id="advActionHighlight" type="checkbox" /><span>Highlight</span></label>
          <label class="toggle"><input id="advActionNotify" type="checkbox" /><span>Notification</span></label>
          <label class="toggle"><input id="advActionSound" type="checkbox" /><span>Sound</span></label>
          <label class="toggle"><input id="advActionStop" type="checkbox" /><span>Stop</span></label>
          <label class="toggle"><input id="advActionFocus" type="checkbox" /><span>Focus tab</span></label>
          <label class="toggle"><input id="advActionAutoClick" type="checkbox" /><span>Auto-click</span></label>
          <button type="button" id="advEnableNotifications" class="btn">Enable notifications…</button>
        </div>
      </div>

      <div class="row row--wrap">
        <div class="label">Auto-click (safety gated)</div>
        <label class="toggle"><input id="advAutoClickEnabled" type="checkbox" /><span>Enable auto-click</span></label>
        <label class="toggle"><input id="advAutoClickConfirm" type="checkbox" /><span>I understand the risks</span></label>
        <label class="field">
          <span class="field__label">Method</span>
          <select id="advAutoClickMethod" class="field__input">
            <option value="cssSelector">Click CSS selector</option>
            <option value="linkText">Click first link containing text</option>
          </select>
        </label>
        <label class="field">
          <span class="field__label">CSS selector</span>
          <input id="advAutoClickSelector" class="field__input" type="text" placeholder="e.g. button.buy" />
        </label>
        <label class="field">
          <span class="field__label">Link text</span>
          <input id="advAutoClickLinkText" class="field__input" type="text" placeholder="e.g. Checkout" />
        </label>
        <label class="toggle"><input id="advAutoClickNewTab" type="checkbox" /><span>Open link in new tab</span></label>
        <label class="field">
          <span class="field__label">Cooldown (seconds)</span>
          <input id="advAutoClickCooldown" class="field__input" type="number" min="0" step="1" />
        </label>
        <div class="help">Auto-click runs at most once per detection event.</div>
      </div>

      <div class="row row--wrap">
        <div class="label">Scheduling</div>
        <label class="field">
          <span class="field__label">Mode</span>
          <select id="advScheduleMode" class="field__input">
            <option value="none">None</option>
            <option value="delay">Start after delay</option>
            <option value="timeOfDay">Start at time of day</option>
          </select>
        </label>
        <label class="field">
          <span class="field__label">Start after (minutes)</span>
          <input id="advScheduleDelay" class="field__input" type="number" min="1" step="1" />
        </label>
        <label class="field">
          <span class="field__label">Time of day</span>
          <input id="advScheduleTime" class="field__input" type="time" />
        </label>
      </div>

      <div class="row row--wrap">
        <div class="label">Persistence</div>
        <label class="toggle"><input id="advRememberDomain" type="checkbox" /><span>Remember settings for this site</span></label>
        <label class="toggle"><input id="advAutoResumeDomain" type="checkbox" ${autoResumeDisabledAttr} /><span>Auto-resume this site on startup</span></label>
        <div class="help">${autoResumeHelp}</div>
      </div>
    `;

    const adv = draft.advanced ?? { enabled: false };
    (document.getElementById("advHardReload") as HTMLInputElement).checked = Boolean(adv.hardReload);
    (document.getElementById("advJitterEnabled") as HTMLInputElement).checked = Boolean(adv.jitter?.enabled);
    (document.getElementById("advJitterMin") as HTMLInputElement).value = String(adv.jitter?.minSeconds ?? draft.intervalSeconds);
    (document.getElementById("advJitterMax") as HTMLInputElement).value = String(adv.jitter?.maxSeconds ?? draft.intervalSeconds);
    (document.getElementById("advIdleDelay") as HTMLInputElement).value = String(adv.idleResumeDelaySeconds ?? 3);
    (document.getElementById("advStopCount") as HTMLInputElement).value = adv.stopAfter?.count ? String(adv.stopAfter.count) : "";
    (document.getElementById("advStopMinutes") as HTMLInputElement).value = adv.stopAfter?.durationMinutes ? String(adv.stopAfter.durationMinutes) : "";
    (document.getElementById("advOnlyIfActive") as HTMLInputElement).checked = Boolean(adv.visibility?.onlyIfActive);
    (document.getElementById("advRefreshInBackground") as HTMLInputElement).checked = adv.visibility?.refreshInBackground ?? true;

    const det = adv.detection ?? { enabled: false, keyword: "", mode: "present", source: "visibleText", caseSensitive: false, actions: {} };
    (document.getElementById("advDetectEnabled") as HTMLInputElement).checked = det.enabled;
    (document.getElementById("advKeyword") as HTMLInputElement).value = det.keyword;
    (document.getElementById("advDetectMode") as HTMLSelectElement).value = det.mode;
    (document.getElementById("advDetectSource") as HTMLSelectElement).value = det.source;
    (document.getElementById("advCaseSensitive") as HTMLInputElement).checked = det.caseSensitive;
    (document.getElementById("advContinue") as HTMLInputElement).checked = Boolean(det.actions.continueRefreshingAfterDetection);
    (document.getElementById("advActionBanner") as HTMLInputElement).checked = det.actions.showBanner ?? true;
    (document.getElementById("advActionHighlight") as HTMLInputElement).checked = Boolean(det.actions.highlightMatch);
    (document.getElementById("advActionNotify") as HTMLInputElement).checked = Boolean(det.actions.notify);
    (document.getElementById("advActionSound") as HTMLInputElement).checked = Boolean(det.actions.playSound);
    (document.getElementById("advActionStop") as HTMLInputElement).checked = Boolean(det.actions.stopRefreshing);
    (document.getElementById("advActionFocus") as HTMLInputElement).checked = Boolean(det.actions.focusTab);
    (document.getElementById("advActionAutoClick") as HTMLInputElement).checked = Boolean(det.actions.autoClick);

    const ac = adv.autoClick ?? { enabled: false, confirmed: false, method: "cssSelector" };
    (document.getElementById("advAutoClickEnabled") as HTMLInputElement).checked = Boolean(ac.enabled);
    (document.getElementById("advAutoClickConfirm") as HTMLInputElement).checked = Boolean(ac.confirmed);
    (document.getElementById("advAutoClickMethod") as HTMLSelectElement).value = ac.method;
    (document.getElementById("advAutoClickSelector") as HTMLInputElement).value = ac.selector ?? "";
    (document.getElementById("advAutoClickLinkText") as HTMLInputElement).value = ac.linkText ?? "";
    (document.getElementById("advAutoClickNewTab") as HTMLInputElement).checked = Boolean(ac.openInNewTab);
    (document.getElementById("advAutoClickCooldown") as HTMLInputElement).value = String(ac.cooldownSeconds ?? 30);

    const sched = adv.scheduling ?? { mode: "none" };
    (document.getElementById("advScheduleMode") as HTMLSelectElement).value = sched.mode;
    (document.getElementById("advScheduleDelay") as HTMLInputElement).value = sched.startAfterMinutes ? String(sched.startAfterMinutes) : "";
    (document.getElementById("advScheduleTime") as HTMLInputElement).value = sched.timeOfDay ?? "";

    const pers = adv.persistence ?? {};
    (document.getElementById("advRememberDomain") as HTMLInputElement).checked = Boolean(pers.rememberForDomain);
    const autoResumeEl = document.getElementById("advAutoResumeDomain") as HTMLInputElement;
    autoResumeEl.checked = hostPermissionsSupported && Boolean(pers.autoResumeForDomain);
    autoResumeEl.disabled = !hostPermissionsSupported;

    const bind = (id: string, handler: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", () => {
        handler();
        void scheduleConfigUpdate();
      });
    };

    bind("advHardReload", () => {
      const hardReload = (document.getElementById("advHardReload") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { hardReload } });
    });
    bind("advJitterEnabled", () => {
      const enabled = (document.getElementById("advJitterEnabled") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { jitter: { enabled } } });
    });
    bind("advJitterMin", () => {
      const minSeconds = Number((document.getElementById("advJitterMin") as HTMLInputElement).value);
      if (!Number.isFinite(minSeconds)) return;
      draft = mergeRefreshDefaults(draft, { advanced: { jitter: { minSeconds } } });
    });
    bind("advJitterMax", () => {
      const maxSeconds = Number((document.getElementById("advJitterMax") as HTMLInputElement).value);
      if (!Number.isFinite(maxSeconds)) return;
      draft = mergeRefreshDefaults(draft, { advanced: { jitter: { maxSeconds } } });
    });
    bind("advIdleDelay", () => {
      const idleResumeDelaySeconds = Number((document.getElementById("advIdleDelay") as HTMLInputElement).value);
      if (!Number.isFinite(idleResumeDelaySeconds)) return;
      draft = mergeRefreshDefaults(draft, { advanced: { idleResumeDelaySeconds } });
    });
    bind("advStopCount", () => {
      const raw = (document.getElementById("advStopCount") as HTMLInputElement).value.trim();
      const count = raw ? Number(raw) : undefined;
      draft = mergeRefreshDefaults(draft, { advanced: { stopAfter: { count: Number.isFinite(count) ? count : undefined } } });
    });
    bind("advStopMinutes", () => {
      const raw = (document.getElementById("advStopMinutes") as HTMLInputElement).value.trim();
      const durationMinutes = raw ? Number(raw) : undefined;
      draft = mergeRefreshDefaults(draft, { advanced: { stopAfter: { durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : undefined } } });
    });
    bind("advOnlyIfActive", () => {
      const onlyIfActive = (document.getElementById("advOnlyIfActive") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { visibility: { onlyIfActive } } });
    });
    bind("advRefreshInBackground", () => {
      const refreshInBackground = (document.getElementById("advRefreshInBackground") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { visibility: { refreshInBackground } } });
    });

    bind("advDetectEnabled", () => {
      const enabled = (document.getElementById("advDetectEnabled") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { enabled } } });
    });
    bind("advKeyword", () => {
      const keyword = (document.getElementById("advKeyword") as HTMLInputElement).value;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { keyword } } });
    });
    bind("advDetectMode", () => {
      const mode = (document.getElementById("advDetectMode") as HTMLSelectElement).value as "present" | "missing";
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { mode } } });
    });
    bind("advDetectSource", () => {
      const source = (document.getElementById("advDetectSource") as HTMLSelectElement).value as "visibleText" | "html";
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { source } } });
    });
    bind("advCaseSensitive", () => {
      const caseSensitive = (document.getElementById("advCaseSensitive") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { caseSensitive } } });
    });
    bind("advContinue", () => {
      const continueRefreshingAfterDetection = (document.getElementById("advContinue") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { continueRefreshingAfterDetection } } } });
    });
    bind("advActionBanner", () => {
      const showBanner = (document.getElementById("advActionBanner") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { showBanner } } } });
    });
    bind("advActionHighlight", () => {
      const highlightMatch = (document.getElementById("advActionHighlight") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { highlightMatch } } } });
    });
    bind("advActionNotify", () => {
      const notify = (document.getElementById("advActionNotify") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { notify } } } });
    });
    bind("advActionSound", () => {
      const playSound = (document.getElementById("advActionSound") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { playSound } } } });
    });
    bind("advActionStop", () => {
      const stopRefreshing = (document.getElementById("advActionStop") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { stopRefreshing } } } });
    });
    bind("advActionFocus", () => {
      const focusTab = (document.getElementById("advActionFocus") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { focusTab } } } });
    });
    bind("advActionAutoClick", () => {
      const autoClick = (document.getElementById("advActionAutoClick") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { detection: { actions: { autoClick } } } });
    });

    bind("advAutoClickEnabled", () => {
      const enabled = (document.getElementById("advAutoClickEnabled") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { autoClick: { enabled, confirmed: false } } });
      (document.getElementById("advAutoClickConfirm") as HTMLInputElement).checked = false;
    });
    bind("advAutoClickConfirm", () => {
      const confirmed = (document.getElementById("advAutoClickConfirm") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { autoClick: { confirmed } } });
    });
    bind("advAutoClickMethod", () => {
      const method = (document.getElementById("advAutoClickMethod") as HTMLSelectElement).value as "cssSelector" | "linkText";
      draft = mergeRefreshDefaults(draft, { advanced: { autoClick: { method } } });
    });
    bind("advAutoClickSelector", () => {
      const selector = (document.getElementById("advAutoClickSelector") as HTMLInputElement).value;
      draft = mergeRefreshDefaults(draft, { advanced: { autoClick: { selector } } });
    });
    bind("advAutoClickLinkText", () => {
      const linkText = (document.getElementById("advAutoClickLinkText") as HTMLInputElement).value;
      draft = mergeRefreshDefaults(draft, { advanced: { autoClick: { linkText } } });
    });
    bind("advAutoClickNewTab", () => {
      const openInNewTab = (document.getElementById("advAutoClickNewTab") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { autoClick: { openInNewTab } } });
    });
    bind("advAutoClickCooldown", () => {
      const cooldownSeconds = Number((document.getElementById("advAutoClickCooldown") as HTMLInputElement).value);
      if (!Number.isFinite(cooldownSeconds)) return;
      draft = mergeRefreshDefaults(draft, { advanced: { autoClick: { cooldownSeconds } } });
    });

    bind("advScheduleMode", () => {
      const mode = (document.getElementById("advScheduleMode") as HTMLSelectElement).value as "none" | "delay" | "timeOfDay";
      draft = mergeRefreshDefaults(draft, { advanced: { scheduling: { mode } } });
    });
    bind("advScheduleDelay", () => {
      const raw = (document.getElementById("advScheduleDelay") as HTMLInputElement).value.trim();
      const startAfterMinutes = raw ? Number(raw) : undefined;
      draft = mergeRefreshDefaults(draft, {
        advanced: {
          scheduling: {
            startAfterMinutes: Number.isFinite(startAfterMinutes) ? startAfterMinutes : undefined,
          },
        },
      });
    });
    bind("advScheduleTime", () => {
      const timeOfDay = (document.getElementById("advScheduleTime") as HTMLInputElement).value;
      draft = mergeRefreshDefaults(draft, { advanced: { scheduling: { timeOfDay } } });
    });

    bind("advRememberDomain", () => {
      const rememberForDomain = (document.getElementById("advRememberDomain") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { persistence: { rememberForDomain } } });
    });
    bind("advAutoResumeDomain", () => {
      const autoResumeForDomain = (document.getElementById("advAutoResumeDomain") as HTMLInputElement).checked;
      draft = mergeRefreshDefaults(draft, { advanced: { persistence: { autoResumeForDomain } } });
    });

    const btn = document.getElementById("advEnableNotifications") as HTMLButtonElement | null;
    btn?.addEventListener("click", async () => {
      try {
        const res = await sendToBackground({ type: "REQUEST_PERMISSION", kind: "notifications" });
        setNotice(res.granted ? "Notifications enabled." : "Notifications not enabled.");
      } catch {
        setNotice("Couldn’t request notifications permission.");
      }
    });
  }

  async function refreshUi(): Promise<EngineStatus> {
    const status = await sendToBackground({ type: "STATUS", tabId });
    running = status.running;
    $("toggleButton").textContent = running ? "Stop" : "Start";
    renderStatus(status);
    return status;
  }

  const initialStatus = await refreshUi();
  if (initialStatus.config) {
    draft = forceAdvancedEnabled(defaultsFromConfig(initialStatus.config), root.globals.advancedMode);
    draft = mergeRefreshDefaults(draft, { badge: { enabled: root.globals.badgeEnabled } });
    setScopeButtons(draft.scope);
    setPresetActive(draft.intervalSeconds);
    (document.getElementById("customSeconds") as HTMLInputElement).value = String(draft.intervalSeconds);
    (document.getElementById("pauseOnInteraction") as HTMLInputElement).checked = draft.pauseOnInteraction;
    (document.getElementById("scrollRestore") as HTMLInputElement).checked = draft.scrollRestore;
  }

  renderAdvancedUi();

  const statusTimer = window.setInterval(() => {
    void refreshUi();
  }, 1000);

  window.addEventListener("beforeunload", () => {
    window.clearInterval(statusTimer);
  });

  $("toggleButton").addEventListener("click", async () => {
    clearIntervalError();
    const interval = draft.intervalSeconds;
    const validation = validateIntervalSeconds(interval);
    if (!validation.ok) {
      showIntervalError(validation.error);
      return;
    }

    let shouldClose = false;

    try {
      if (running) {
        await sendToBackground({ type: "STOP", tabId });
        setNotice("");
      } else {
        // If the user hasn't chosen a preference yet, enable the badge countdown by default
        // so they can see the time-to-next-refresh even after the popup closes.
        if (!root.globals.badgeEnabled && !root.globals.badgePreferenceSet) {
          await sendToBackground({
            type: "SET_GLOBALS",
            patch: { badgeEnabled: true, badgePreferenceSet: true },
          });
          root = { ...root, globals: { ...root.globals, badgeEnabled: true, badgePreferenceSet: true } };
          draft = mergeRefreshDefaults(draft, { badge: { enabled: true } });
        }

        const config = buildConfigForTab(draft, root, url);
        await sendToBackground({ type: "START", tabId, config });
        shouldClose = true;

        // Optional persistence (domain-level)
        if (root.globals.advancedMode && config.advanced?.enabled) {
          const persistence = config.advanced?.persistence;
          if (persistence?.rememberForDomain && hostname) {
            const toSave = forceAdvancedEnabled(defaultsFromConfig(config), false);
            await sendToBackground({ type: "SET_DOMAIN_DEFAULT", domain: hostname, config: toSave });
          }
          if (hostPermissionsSupported && persistence?.autoResumeForDomain && hostname) {
            await sendToBackground({ type: "SET_AUTO_RESUME_DOMAIN", domain: hostname, enabled: true });
          }
        }
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Could not start/stop. See console.");
    }

    if (shouldClose) {
      window.close();
      return;
    }

    await refreshUi();
  });
}

void main().catch((err) => {
  console.error(err);
  setHidden("app", true);
  setHidden("restricted", false);
  setText(
    "restrictedReason",
    err instanceof Error ? err.message : "Unexpected error. See console.",
  );
});
