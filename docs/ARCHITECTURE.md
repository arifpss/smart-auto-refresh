# Architecture (MV3)

Smart Auto Refresh is designed for MV3 service worker suspension safety.

## High-level modules

- `src/background/serviceWorker.ts`
  - Registers listeners and acts as coordinator.
- `src/background/state.ts`
  - Stores per-tab active task config in `chrome.storage.session`.
  - Re-injects the content script on tab reload to keep the loop alive.
  - Maintains an optional “resume list” (configuration only). This Chrome Web Store–ready build does not request
    site access permissions, so startup auto-resume is disabled.
- `src/content/*`
  - The per-tab refresh engine (countdown, pauses, detection, scroll restore).
  - Runs timers in the content script (not in the service worker) to avoid SW suspension issues.
- `src/popup/*`
  - Basic controls + advanced accordion (only when Advanced Mode is enabled).
- `src/options/*`
  - Global defaults, permissions gating, profiles, import/export.
- `src/shared/*`
  - Schema types, storage/migrations, validators, shared utilities.

## Message flow (ASCII)

Popup start:

```
Popup  ── START(tabId, config) ──▶ Service worker
Service worker ── inject contentScript.js (if missing) ─▶ Tab
Service worker ── ENGINE_START(config) ────────────────▶ Content script
Content script ── countdown + actions + reload loop ───▶ Page reload
```

On reload:

```
Tab reload completes
Service worker (tabs.onUpdated) ── reinject + ENGINE_START(resume=true) ─▶ Content script
Content script restores scroll + continues countdown
```

## Storage schema

- `schemaVersion`: versioned root object.
- `globals`: UI and global toggles.
- `defaults`: default config for new tasks.
- `profiles`: named config sets.
- `domainDefaults`: optional per-domain configs.
- `autoResume`: optional list of domains/configs for manual resume (config only; no logs).
- `sounds`: optional custom sound data URL.
