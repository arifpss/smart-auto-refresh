import {
  type BackgroundRequest,
  type BackgroundResponse,
  type DeepPartial,
  type RefreshDefaults,
  type StorageRoot,
  type ThemeMode,
} from "../shared/types";
import {
  clampIntervalSeconds,
  safeParseImportJson,
  sanitizeRefreshDefaults,
  validateIntervalSeconds,
} from "../shared/validators";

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

function toast(message: string) {
  const el = $("toast");
  el.textContent = message;
  el.classList.remove("hidden");
  window.setTimeout(() => el.classList.add("hidden"), 2400);
}

function setError(id: string, message: string) {
  (document.getElementById(id) as HTMLElement).textContent = message;
}

function clearError(id: string) {
  setError(id, "");
}

function applyTheme(theme: ThemeMode) {
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

function readNumber(id: string): number | undefined {
  const raw = (document.getElementById(id) as HTMLInputElement).value.trim();
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

function setNumber(id: string, value: number | undefined) {
  (document.getElementById(id) as HTMLInputElement).value =
    typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function renderDefaultProfileSelect(root: StorageRoot) {
  const select = document.getElementById("defaultProfile") as HTMLSelectElement;
  select.innerHTML = "";
  for (const p of root.profiles) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    select.appendChild(opt);
  }
  select.value = root.globals.defaultProfileId;
}

function renderProfiles(root: StorageRoot) {
  const list = $("profilesList");
  list.innerHTML = "";

  for (const profile of root.profiles) {
    const item = document.createElement("div");
    item.className = "profile";
    const isDefault = profile.id === root.globals.defaultProfileId;
    item.innerHTML = `
      <div class="profile__row">
        <div class="profile__name"></div>
        <div class="profile__actions">
          <button class="btn btn--secondary" data-action="default">${isDefault ? "Default" : "Make default"}</button>
          <button class="btn btn--secondary" data-action="edit">Edit</button>
          <button class="btn btn--secondary" data-action="rename">Rename</button>
          <button class="btn" data-action="duplicate">Duplicate</button>
          <button class="btn" data-action="delete">Delete</button>
        </div>
      </div>
      <details class="accordion hidden" data-editor>
        <summary>Profile config (JSON)</summary>
        <div class="grid">
          <textarea class="field__input" rows="10" spellcheck="false"></textarea>
          <div class="row">
            <button class="btn btn--secondary" data-action="saveConfig">Save</button>
            <button class="btn" data-action="cancelEdit">Cancel</button>
          </div>
          <div class="help">This validates and sanitizes values. Advanced features still require Advanced Mode.</div>
        </div>
      </details>
    `;

    (item.querySelector(".profile__name") as HTMLElement).textContent = profile.name;

    const editor = item.querySelector<HTMLElement>("[data-editor]");
    const textarea = item.querySelector("textarea") as HTMLTextAreaElement;

    item.querySelectorAll<HTMLButtonElement>("button[data-action]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const action = btn.dataset.action;
        if (action === "default") {
          if (isDefault) return;
          await sendToBackground({ type: "SET_GLOBALS", patch: { defaultProfileId: profile.id } });
          const next = await sendToBackground({ type: "GET_GLOBALS" });
          renderDefaultProfileSelect(next);
          renderProfiles(next);
          toast("Default profile updated");
        }
        if (action === "edit") {
          if (!editor) return;
          editor.classList.remove("hidden");
          textarea.value = JSON.stringify(profile.config, null, 2);
          editor.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        if (action === "rename") {
          const name = window.prompt("Profile name", profile.name)?.trim();
          if (!name) return;
          await sendToBackground({ type: "UPDATE_PROFILE", profileId: profile.id, patch: { name } });
          const next = await sendToBackground({ type: "GET_GLOBALS" });
          renderDefaultProfileSelect(next);
          renderProfiles(next);
          toast("Profile renamed");
        }
        if (action === "duplicate") {
          await sendToBackground({ type: "DUPLICATE_PROFILE", profileId: profile.id });
          const next = await sendToBackground({ type: "GET_GLOBALS" });
          renderDefaultProfileSelect(next);
          renderProfiles(next);
          toast("Profile duplicated");
        }
        if (action === "delete") {
          const ok = window.confirm(`Delete profile “${profile.name}”?`);
          if (!ok) return;
          await sendToBackground({ type: "DELETE_PROFILE", profileId: profile.id });
          const next = await sendToBackground({ type: "GET_GLOBALS" });
          renderDefaultProfileSelect(next);
          renderProfiles(next);
          toast("Profile deleted");
        }
        if (action === "cancelEdit") {
          editor?.classList.add("hidden");
        }
        if (action === "saveConfig") {
          const parsed = safeParseImportJson(textarea.value);
          if (!parsed.ok) {
            toast(parsed.error);
            return;
          }
          const sanitized = sanitizeRefreshDefaults(parsed.value, root.defaults);
          await sendToBackground({ type: "SET_PROFILE_CONFIG", profileId: profile.id, config: sanitized });
          const next = await sendToBackground({ type: "GET_GLOBALS" });
          renderDefaultProfileSelect(next);
          renderProfiles(next);
          toast("Profile saved");
        }
      });
    });

    list.appendChild(item);
  }
}

async function syncNotificationStatus() {
  const has = await sendToBackground({ type: "HAS_NOTIFICATIONS_PERMISSION" });
  $("notificationsStatus").textContent = has.enabled
    ? "Notifications permission: enabled"
    : "Notifications permission: not enabled";
}

async function main() {
  const manifest = chrome.runtime.getManifest();
  const optionalHostPermissions = (manifest as unknown as { optional_host_permissions?: unknown })
    .optional_host_permissions;
  const hostPermissionsSupported =
    Array.isArray(optionalHostPermissions) && optionalHostPermissions.length > 0;

  $("version").textContent = manifest.version;

  let root = await sendToBackground({ type: "GET_GLOBALS" });

  applyTheme(root.globals.theme);

  (document.getElementById("advancedMode") as HTMLInputElement).checked = root.globals.advancedMode;
  (document.getElementById("badgeEnabled") as HTMLInputElement).checked = root.globals.badgeEnabled;
  (document.getElementById("defaultPause") as HTMLInputElement).checked = root.defaults.pauseOnInteraction;
  (document.getElementById("defaultScroll") as HTMLInputElement).checked = root.defaults.scrollRestore;
  (document.getElementById("defaultScope") as HTMLSelectElement).value = root.defaults.scope;
  (document.getElementById("defaultInterval") as HTMLInputElement).value = String(root.defaults.intervalSeconds);
  (document.getElementById("theme") as HTMLSelectElement).value = root.globals.theme;

  renderDefaultProfileSelect(root);

  const advCard = $("advancedDefaultsCard");
  const autoResumeCard = $("autoResumeCard");
  const soundsCard = $("soundsCard");
  const setAdvancedVisibility = (enabled: boolean) => {
    advCard.classList.toggle("hidden", !enabled);
    autoResumeCard.classList.toggle("hidden", !enabled);
    soundsCard.classList.toggle("hidden", !enabled);
  };
  setAdvancedVisibility(root.globals.advancedMode);

  // Advanced defaults
  const adv = root.defaults.advanced ?? { enabled: false };
  (document.getElementById("idleResumeDelay") as HTMLInputElement).value = String(adv.idleResumeDelaySeconds ?? 3);
  (document.getElementById("jitterEnabled") as HTMLInputElement).checked = Boolean(adv.jitter?.enabled);
  (document.getElementById("jitterMin") as HTMLInputElement).value = String(adv.jitter?.minSeconds ?? root.defaults.intervalSeconds);
  (document.getElementById("jitterMax") as HTMLInputElement).value = String(adv.jitter?.maxSeconds ?? root.defaults.intervalSeconds);
  (document.getElementById("hardReloadDefault") as HTMLInputElement).checked = Boolean(adv.hardReload);
  setNumber("stopAfterCount", adv.stopAfter?.count);
  setNumber("stopAfterMinutes", adv.stopAfter?.durationMinutes);
  (document.getElementById("onlyIfActive") as HTMLInputElement).checked = Boolean(adv.visibility?.onlyIfActive);
  (document.getElementById("refreshInBackground") as HTMLInputElement).checked = adv.visibility?.refreshInBackground ?? true;

  const det = adv.detection ?? { enabled: false, keyword: "", mode: "present", source: "visibleText", caseSensitive: false, actions: {} };
  (document.getElementById("detectEnabled") as HTMLInputElement).checked = det.enabled;
  (document.getElementById("detectKeyword") as HTMLInputElement).value = det.keyword;
  (document.getElementById("detectMode") as HTMLSelectElement).value = det.mode;
  (document.getElementById("detectSource") as HTMLSelectElement).value = det.source;
  (document.getElementById("detectCase") as HTMLInputElement).checked = det.caseSensitive;
  (document.getElementById("continueAfterDetection") as HTMLInputElement).checked = Boolean(det.actions.continueRefreshingAfterDetection);
  (document.getElementById("actionBanner") as HTMLInputElement).checked = det.actions.showBanner ?? true;
  (document.getElementById("actionHighlight") as HTMLInputElement).checked = Boolean(det.actions.highlightMatch);
  (document.getElementById("actionNotify") as HTMLInputElement).checked = Boolean(det.actions.notify);
  (document.getElementById("actionSound") as HTMLInputElement).checked = Boolean(det.actions.playSound);
  (document.getElementById("actionStop") as HTMLInputElement).checked = Boolean(det.actions.stopRefreshing);
  (document.getElementById("actionFocus") as HTMLInputElement).checked = Boolean(det.actions.focusTab);
  (document.getElementById("actionAutoClick") as HTMLInputElement).checked = Boolean(det.actions.autoClick);

  const ac = adv.autoClick ?? { enabled: false, confirmed: false, method: "cssSelector" };
  (document.getElementById("autoClickEnabled") as HTMLInputElement).checked = Boolean(ac.enabled);
  (document.getElementById("autoClickMethod") as HTMLSelectElement).value = ac.method;
  (document.getElementById("autoClickSelector") as HTMLInputElement).value = ac.selector ?? "";
  (document.getElementById("autoClickLinkText") as HTMLInputElement).value = ac.linkText ?? "";
  (document.getElementById("autoClickNewTab") as HTMLInputElement).checked = Boolean(ac.openInNewTab);
  (document.getElementById("autoClickCooldown") as HTMLInputElement).value = String(ac.cooldownSeconds ?? 30);

  const sched = adv.scheduling ?? { mode: "none" };
  (document.getElementById("scheduleMode") as HTMLSelectElement).value = sched.mode;
  setNumber("scheduleDelay", sched.startAfterMinutes);
  (document.getElementById("scheduleTime") as HTMLInputElement).value = sched.timeOfDay ?? "";

  const pers = adv.persistence ?? {};
  (document.getElementById("rememberForDomainDefault") as HTMLInputElement).checked = Boolean(pers.rememberForDomain);
  const autoResumeForDomainDefault = document.getElementById("autoResumeForDomainDefault") as HTMLInputElement;
  autoResumeForDomainDefault.checked = Boolean(pers.autoResumeForDomain);
  autoResumeForDomainDefault.disabled = !hostPermissionsSupported;

  // Auto-resume
  const autoResumeEnabledInput = document.getElementById("autoResumeEnabled") as HTMLInputElement;
  autoResumeEnabledInput.checked = root.autoResume.enabled;
  autoResumeEnabledInput.disabled = !hostPermissionsSupported;
  if (!hostPermissionsSupported && root.autoResume.enabled) {
    await sendToBackground({ type: "SET_AUTO_RESUME_ENABLED", enabled: false });
    root = await sendToBackground({ type: "GET_GLOBALS" });
    autoResumeEnabledInput.checked = false;
  }

  // Sounds
  const soundStatus = $("customSoundStatus");
  soundStatus.textContent = root.sounds.customSound ? `Custom sound: ${root.sounds.customSound.name}` : "Using built-in sound.";

  renderProfiles(root);

  await syncNotificationStatus();

  $("requestNotifications").addEventListener("click", async () => {
    const res = await sendToBackground({ type: "REQUEST_PERMISSION", kind: "notifications" });
    toast(res.granted ? "Notifications enabled" : "Notifications not enabled");
    await syncNotificationStatus();
  });

  $("advancedMode").addEventListener("change", async () => {
    const checked = (document.getElementById("advancedMode") as HTMLInputElement).checked;
    await sendToBackground({ type: "SET_GLOBALS", patch: { advancedMode: checked } });
    root = await sendToBackground({ type: "GET_GLOBALS" });
    setAdvancedVisibility(root.globals.advancedMode);
    toast("Saved");
  });

  $("badgeEnabled").addEventListener("change", async () => {
    const checked = (document.getElementById("badgeEnabled") as HTMLInputElement).checked;
    await sendToBackground({ type: "SET_GLOBALS", patch: { badgeEnabled: checked, badgePreferenceSet: true } });
    toast("Saved");
  });

  $("theme").addEventListener("change", async () => {
    const theme = (document.getElementById("theme") as HTMLSelectElement).value as ThemeMode;
    await sendToBackground({ type: "SET_GLOBALS", patch: { theme } });
    applyTheme(theme);
    toast("Saved");
  });

  $("defaultProfile").addEventListener("change", async () => {
    const defaultProfileId = (document.getElementById("defaultProfile") as HTMLSelectElement).value;
    await sendToBackground({ type: "SET_GLOBALS", patch: { defaultProfileId } });
    root = await sendToBackground({ type: "GET_GLOBALS" });
    renderDefaultProfileSelect(root);
    renderProfiles(root);
    toast("Saved");
  });

  $("defaultPause").addEventListener("change", async () => {
    const checked = (document.getElementById("defaultPause") as HTMLInputElement).checked;
    await sendToBackground({ type: "SET_DEFAULTS", patch: { pauseOnInteraction: checked } });
    toast("Saved");
  });

  $("defaultScroll").addEventListener("change", async () => {
    const checked = (document.getElementById("defaultScroll") as HTMLInputElement).checked;
    await sendToBackground({ type: "SET_DEFAULTS", patch: { scrollRestore: checked } });
    toast("Saved");
  });

  $("defaultScope").addEventListener("change", async () => {
    const scope = (document.getElementById("defaultScope") as HTMLSelectElement).value as "url" | "domain";
    await sendToBackground({ type: "SET_DEFAULTS", patch: { scope } });
    toast("Saved");
  });

  $("defaultInterval").addEventListener("input", async () => {
    clearError("defaultIntervalError");
    const value = Number((document.getElementById("defaultInterval") as HTMLInputElement).value);
    const v = validateIntervalSeconds(value);
    if (!v.ok) {
      setError("defaultIntervalError", v.error);
      return;
    }
    await sendToBackground({
      type: "SET_DEFAULTS",
      patch: { intervalSeconds: clampIntervalSeconds(value) } satisfies Partial<RefreshDefaults>,
    });
  });

  async function updateDefaults(patch: DeepPartial<RefreshDefaults>) {
    await sendToBackground({ type: "SET_DEFAULTS", patch });
    root = await sendToBackground({ type: "GET_GLOBALS" });
  }

  // Advanced default handlers (only wired once; values are sanitized in storage)
  $("idleResumeDelay").addEventListener("change", async () => {
    const n = readNumber("idleResumeDelay");
    await updateDefaults({ advanced: { idleResumeDelaySeconds: n ?? 3 } });
    toast("Saved");
  });
  $("jitterEnabled").addEventListener("change", async () => {
    const enabled = (document.getElementById("jitterEnabled") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { jitter: { enabled } } });
    toast("Saved");
  });
  $("jitterMin").addEventListener("change", async () => {
    const minSeconds = readNumber("jitterMin");
    if (typeof minSeconds !== "number") return;
    await updateDefaults({ advanced: { jitter: { minSeconds } } });
    toast("Saved");
  });
  $("jitterMax").addEventListener("change", async () => {
    const maxSeconds = readNumber("jitterMax");
    if (typeof maxSeconds !== "number") return;
    await updateDefaults({ advanced: { jitter: { maxSeconds } } });
    toast("Saved");
  });
  $("hardReloadDefault").addEventListener("change", async () => {
    const hardReload = (document.getElementById("hardReloadDefault") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { hardReload } });
    toast("Saved");
  });
  $("stopAfterCount").addEventListener("change", async () => {
    const count = readNumber("stopAfterCount");
    await updateDefaults({ advanced: { stopAfter: { count } } });
    toast("Saved");
  });
  $("stopAfterMinutes").addEventListener("change", async () => {
    const durationMinutes = readNumber("stopAfterMinutes");
    await updateDefaults({ advanced: { stopAfter: { durationMinutes } } });
    toast("Saved");
  });
  $("onlyIfActive").addEventListener("change", async () => {
    const onlyIfActive = (document.getElementById("onlyIfActive") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { visibility: { onlyIfActive } } });
    toast("Saved");
  });
  $("refreshInBackground").addEventListener("change", async () => {
    const refreshInBackground = (document.getElementById("refreshInBackground") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { visibility: { refreshInBackground } } });
    toast("Saved");
  });

  const wireDetection = (
    fieldPatch: DeepPartial<NonNullable<NonNullable<RefreshDefaults["advanced"]>["detection"]>>,
  ) => updateDefaults({ advanced: { detection: fieldPatch } });
  const wireDetectionAction = (
    actionPatch: DeepPartial<
      NonNullable<NonNullable<NonNullable<RefreshDefaults["advanced"]>["detection"]>["actions"]>
    >,
  ) => updateDefaults({ advanced: { detection: { actions: actionPatch } } });

  $("detectEnabled").addEventListener("change", async () => {
    const enabled = (document.getElementById("detectEnabled") as HTMLInputElement).checked;
    await wireDetection({ enabled });
    toast("Saved");
  });
  $("detectKeyword").addEventListener("change", async () => {
    const keyword = (document.getElementById("detectKeyword") as HTMLInputElement).value;
    await wireDetection({ keyword });
    toast("Saved");
  });
  $("detectMode").addEventListener("change", async () => {
    const mode = (document.getElementById("detectMode") as HTMLSelectElement).value as "present" | "missing";
    await wireDetection({ mode });
    toast("Saved");
  });
  $("detectSource").addEventListener("change", async () => {
    const source = (document.getElementById("detectSource") as HTMLSelectElement).value as "visibleText" | "html";
    await wireDetection({ source });
    toast("Saved");
  });
  $("detectCase").addEventListener("change", async () => {
    const caseSensitive = (document.getElementById("detectCase") as HTMLInputElement).checked;
    await wireDetection({ caseSensitive });
    toast("Saved");
  });
  $("continueAfterDetection").addEventListener("change", async () => {
    const continueRefreshingAfterDetection = (document.getElementById("continueAfterDetection") as HTMLInputElement).checked;
    await wireDetectionAction({ continueRefreshingAfterDetection });
    toast("Saved");
  });
  $("actionBanner").addEventListener("change", async () => {
    const showBanner = (document.getElementById("actionBanner") as HTMLInputElement).checked;
    await wireDetectionAction({ showBanner });
    toast("Saved");
  });
  $("actionHighlight").addEventListener("change", async () => {
    const highlightMatch = (document.getElementById("actionHighlight") as HTMLInputElement).checked;
    await wireDetectionAction({ highlightMatch });
    toast("Saved");
  });
  $("actionNotify").addEventListener("change", async () => {
    const notify = (document.getElementById("actionNotify") as HTMLInputElement).checked;
    await wireDetectionAction({ notify });
    toast("Saved");
  });
  $("actionSound").addEventListener("change", async () => {
    const playSound = (document.getElementById("actionSound") as HTMLInputElement).checked;
    await wireDetectionAction({ playSound });
    toast("Saved");
  });
  $("actionStop").addEventListener("change", async () => {
    const stopRefreshing = (document.getElementById("actionStop") as HTMLInputElement).checked;
    await wireDetectionAction({ stopRefreshing });
    toast("Saved");
  });
  $("actionFocus").addEventListener("change", async () => {
    const focusTab = (document.getElementById("actionFocus") as HTMLInputElement).checked;
    await wireDetectionAction({ focusTab });
    toast("Saved");
  });
  $("actionAutoClick").addEventListener("change", async () => {
    const autoClick = (document.getElementById("actionAutoClick") as HTMLInputElement).checked;
    await wireDetectionAction({ autoClick });
    toast("Saved");
  });

  $("autoClickEnabled").addEventListener("change", async () => {
    const enabled = (document.getElementById("autoClickEnabled") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { autoClick: { enabled, confirmed: false } } });
    toast("Saved");
  });
  $("autoClickMethod").addEventListener("change", async () => {
    const method = (document.getElementById("autoClickMethod") as HTMLSelectElement).value as "cssSelector" | "linkText";
    await updateDefaults({ advanced: { autoClick: { method, confirmed: false } } });
    toast("Saved");
  });
  $("autoClickSelector").addEventListener("change", async () => {
    const selector = (document.getElementById("autoClickSelector") as HTMLInputElement).value;
    await updateDefaults({ advanced: { autoClick: { selector, confirmed: false } } });
    toast("Saved");
  });
  $("autoClickLinkText").addEventListener("change", async () => {
    const linkText = (document.getElementById("autoClickLinkText") as HTMLInputElement).value;
    await updateDefaults({ advanced: { autoClick: { linkText, confirmed: false } } });
    toast("Saved");
  });
  $("autoClickNewTab").addEventListener("change", async () => {
    const openInNewTab = (document.getElementById("autoClickNewTab") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { autoClick: { openInNewTab, confirmed: false } } });
    toast("Saved");
  });
  $("autoClickCooldown").addEventListener("change", async () => {
    const cooldownSeconds = readNumber("autoClickCooldown");
    if (typeof cooldownSeconds !== "number") return;
    await updateDefaults({ advanced: { autoClick: { cooldownSeconds, confirmed: false } } });
    toast("Saved");
  });

  $("scheduleMode").addEventListener("change", async () => {
    const mode = (document.getElementById("scheduleMode") as HTMLSelectElement).value as "none" | "delay" | "timeOfDay";
    await updateDefaults({ advanced: { scheduling: { mode } } });
    toast("Saved");
  });
  $("scheduleDelay").addEventListener("change", async () => {
    const startAfterMinutes = readNumber("scheduleDelay");
    await updateDefaults({ advanced: { scheduling: { startAfterMinutes } } });
    toast("Saved");
  });
  $("scheduleTime").addEventListener("change", async () => {
    const timeOfDay = (document.getElementById("scheduleTime") as HTMLInputElement).value;
    await updateDefaults({ advanced: { scheduling: { timeOfDay } } });
    toast("Saved");
  });

  $("rememberForDomainDefault").addEventListener("change", async () => {
    const rememberForDomain = (document.getElementById("rememberForDomainDefault") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { persistence: { rememberForDomain } } });
    toast("Saved");
  });
  $("autoResumeForDomainDefault").addEventListener("change", async () => {
    const autoResumeForDomain = (document.getElementById("autoResumeForDomainDefault") as HTMLInputElement).checked;
    await updateDefaults({ advanced: { persistence: { autoResumeForDomain } } });
    toast("Saved");
  });

  function renderDomains() {
    const list = $("domainsList");
    list.innerHTML = "";
    const domains = Object.keys(root.domainDefaults).sort();
    if (!domains.length) {
      const empty = document.createElement("div");
      empty.className = "help";
      empty.textContent = "No saved sites yet. Use “Remember settings for this site” in the popup.";
      list.appendChild(empty);
      return;
    }

    for (const domain of domains) {
      const row = document.createElement("div");
      row.className = "profile";
      row.innerHTML = `
        <div class="profile__row">
          <div class="profile__name"></div>
          <div class="profile__actions">
            <button class="btn" data-delete>Delete</button>
          </div>
        </div>
      `;
      (row.querySelector(".profile__name") as HTMLElement).textContent = domain;
      if (hostPermissionsSupported) {
        const actions = row.querySelector(".profile__actions") as HTMLElement;
        const label = document.createElement("label");
        label.className = "toggle";
        label.innerHTML = `<input type="checkbox" data-auto-resume /><span>Auto-resume</span>`;
        actions.insertBefore(label, actions.firstChild);

        const toggle = label.querySelector<HTMLInputElement>("input[data-auto-resume]")!;
        toggle.checked = Boolean(root.autoResume.domains[domain]);
        toggle.addEventListener("change", async () => {
          await sendToBackground({ type: "SET_AUTO_RESUME_DOMAIN", domain, enabled: toggle.checked });
          root = await sendToBackground({ type: "GET_GLOBALS" });
          renderDomains();
          toast("Saved");
        });
      }

      row.querySelector<HTMLButtonElement>("button[data-delete]")!.addEventListener("click", async () => {
        const ok = window.confirm(`Remove saved settings for ${domain}?`);
        if (!ok) return;
        await sendToBackground({ type: "DELETE_DOMAIN_DEFAULT", domain });
        root = await sendToBackground({ type: "GET_GLOBALS" });
        renderDomains();
        toast("Removed");
      });

      list.appendChild(row);
    }
  }

  renderDomains();

  $("autoResumeEnabled").addEventListener("change", async () => {
    if (!hostPermissionsSupported) {
      toast("Auto-resume is disabled in this build.");
      (document.getElementById("autoResumeEnabled") as HTMLInputElement).checked = false;
      return;
    }
    const enabled = (document.getElementById("autoResumeEnabled") as HTMLInputElement).checked;
    await sendToBackground({ type: "SET_AUTO_RESUME_ENABLED", enabled });
    root = await sendToBackground({ type: "GET_GLOBALS" });
    toast("Saved");
  });

  $("hostPermissionsStatus").textContent = hostPermissionsSupported
    ? "Tip: enable only the specific sites you need."
    : "Site access permissions are not requested in this Chrome Web Store–ready build.";

  // Sounds
  $("playBuiltInSound").addEventListener("click", async () => {
    try {
      const audio = new Audio(chrome.runtime.getURL("assets/sounds/alert.wav"));
      await audio.play();
    } catch {
      toast("Could not play sound (autoplay restrictions may apply).");
    }
  });

  $("clearCustomSound").addEventListener("click", async () => {
    await sendToBackground({ type: "CLEAR_CUSTOM_SOUND" });
    root = await sendToBackground({ type: "GET_GLOBALS" });
    soundStatus.textContent = "Using built-in sound.";
    toast("Cleared");
  });

  $("customSoundFile").addEventListener("change", async () => {
    const input = document.getElementById("customSoundFile") as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 300_000) {
      toast("Please choose a smaller file (under ~300KB).");
      input.value = "";
      return;
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.onload = () => {
        const result = reader.result;
        if (typeof result === "string") resolve(result);
        else reject(new Error("Unexpected file reader result"));
      };
      reader.readAsDataURL(file);
    });
    await sendToBackground({ type: "SET_CUSTOM_SOUND", name: file.name, dataUrl });
    root = await sendToBackground({ type: "GET_GLOBALS" });
    soundStatus.textContent = root.sounds.customSound ? `Custom sound: ${root.sounds.customSound.name}` : "Using built-in sound.";
    toast("Saved");
    input.value = "";
  });

  $("addProfile").addEventListener("click", async () => {
    const name = window.prompt("New profile name", "New profile")?.trim();
    if (!name) return;
    await sendToBackground({ type: "ADD_PROFILE", name });
    const next = await sendToBackground({ type: "GET_GLOBALS" });
    renderDefaultProfileSelect(next);
    renderProfiles(next);
    toast("Profile created");
  });

  async function doExport() {
    const res = await sendToBackground({ type: "EXPORT_JSON" });
    const blob = new Blob([res.json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smart-auto-refresh-settings-v${res.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  $("exportBtn").addEventListener("click", () => void doExport());
  $("exportBtn2").addEventListener("click", () => void doExport());

  $("importFile").addEventListener("change", async () => {
    const input = document.getElementById("importFile") as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await sendToBackground({ type: "IMPORT_JSON", jsonText: text });
    toast(res.ok ? "Imported settings" : `Import failed: ${res.error}`);
    if (res.ok) window.location.reload();
  });
}

void main().catch((err) => {
  console.error(err);
  toast(err instanceof Error ? err.message : "Unexpected error");
});
