import { SCHEMA_VERSION, type DeepPartial, type GlobalSettings, type RefreshDefaults, type StorageRoot } from "./types";
import { mergeRefreshDefaults } from "./dom";
import { migrateStorageRoot, safeParseImportJson, validateImportStorageRoot } from "./validators";

const STORAGE_KEY = "smartAutoRefresh";

async function getRaw(): Promise<unknown> {
  const res = await chrome.storage.local.get(STORAGE_KEY);
  return res[STORAGE_KEY];
}

async function setRaw(value: StorageRoot): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: value });
}

async function updateRoot(mutator: (root: StorageRoot) => void): Promise<void> {
  const root = await loadRoot();
  mutator(root);
  await setRaw(root);
}

export async function loadRoot(): Promise<StorageRoot> {
  const raw = await getRaw();
  const migrated = migrateStorageRoot(raw);
  await setRaw(migrated);
  return migrated;
}

export async function loadGlobals(): Promise<StorageRoot> {
  const root = await loadRoot();
  return root;
}

export async function setGlobals(patch: Partial<GlobalSettings>): Promise<void> {
  await updateRoot((root) => {
    root.globals = { ...root.globals, ...patch };
  });
}

export async function setDefaults(patch: DeepPartial<RefreshDefaults>): Promise<void> {
  await updateRoot((root) => {
    root.defaults = mergeRefreshDefaults(root.defaults, patch);
    // keep default profile aligned if it exists
    root.profiles = root.profiles.map((p) =>
      p.id === "default" ? { ...p, config: root.defaults } : p,
    );
  });
}

export async function updateProfiles(
  update: (profiles: StorageRoot["profiles"], defaults: RefreshDefaults) => StorageRoot["profiles"],
): Promise<void> {
  await updateRoot((root) => {
    root.profiles = update([...root.profiles], root.defaults);
  });
}

export async function setDomainDefault(domain: string, config: RefreshDefaults): Promise<void> {
  await updateRoot((root) => {
    root.domainDefaults[domain] = config;
  });
}

export async function deleteDomainDefault(domain: string): Promise<void> {
  await updateRoot((root) => {
    delete root.domainDefaults[domain];
    delete root.autoResume.domains[domain];
  });
}

export async function setAutoResumeDomain(domain: string, enabled: boolean): Promise<void> {
  await updateRoot((root) => {
    if (enabled) {
      root.autoResume.domains[domain] = root.domainDefaults[domain] ?? root.defaults;
    } else {
      delete root.autoResume.domains[domain];
    }
  });
}

export async function setAutoResumeEnabled(enabled: boolean): Promise<void> {
  await updateRoot((root) => {
    root.autoResume.enabled = enabled;
  });
}

export async function setCustomSound(name: string, dataUrl: string): Promise<void> {
  await updateRoot((root) => {
    root.sounds.customSound = { name, dataUrl };
  });
}

export async function clearCustomSound(): Promise<void> {
  await updateRoot((root) => {
    delete root.sounds.customSound;
  });
}

export async function exportJson(): Promise<{ version: number; json: string }> {
  const root = await loadRoot();
  return { version: SCHEMA_VERSION, json: JSON.stringify(root, null, 2) };
}

export async function importJson(jsonText: string): Promise<{ ok: boolean; error?: string }> {
  const parsed = safeParseImportJson(jsonText);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const validated = validateImportStorageRoot(parsed.value);
  if (!validated.ok) return { ok: false, error: validated.error };
  await setRaw(validated.value);
  return { ok: true };
}
