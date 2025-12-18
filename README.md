# Smart Auto Refresh

Smart Auto Refresh is a free, privacy‑first Chrome extension (Manifest V3) that refreshes the current tab on a schedule — safely.

Key goals:
- No tracking, no analytics, no ads, no upsells.
- Minimal permissions by default.
- Robust behavior (pause on interaction, scroll restore, safe keyword detection actions).

## Features

**Basic (Popup)**
- Start/Stop auto-refresh for the current tab.
- Presets + custom interval with validation (min 5s).
- Clear status: running/stopped + interval + countdown.
- Pause-on-interaction (typing, clicking, scrolling, selecting) with idle resume.
- Restore scroll position after reload.
- Scope: this URL vs this domain (URL-scope stops if the URL changes).

**Advanced (Enable in Settings)**
- Randomized interval (jitter).
- Hard refresh (bypass cache) via `chrome.tabs.reload({ bypassCache: true })`.
- Stop after N refreshes or after duration.
- Visibility conditions: only when active / allow background refresh.
- Keyword detection (present/missing, visible text/HTML) with actions:
  - Banner + optional highlight
  - Desktop notification (optional permission)
  - Play sound (built-in or custom)
  - Stop refreshing
  - Focus tab
  - Auto-click (safety gated; requires per-tab confirmation)
- Scheduling: start after delay or at a time of day.
- Profiles + Import/Export (JSON, versioned).
- Optional persistence: remember settings per site (domain-level defaults).

## Permissions (why)

Default permissions:
- `storage`: save your settings locally (no history/log UI).
- `activeTab`: allow starting on the currently active tab without broad host permissions.
- `scripting`: inject the content script only when needed.

Optional permissions:
- `notifications`: only when you enable notification actions for keyword detection.
 
No host permissions are requested by default. The extension runs on the current tab when you use it.

## Privacy

No data collection. No tracking. No remote code. No external CDNs.

See `PRIVACY.md`.

## Home page (in-extension)

Open `home.html` (or click **Help** in the popup) for a built-in landing page with quick start, features, privacy, and troubleshooting.

## Build & Load (unpacked)

1. Install dependencies:
   - `npm i`
2. Generate icons:
   - `npm run generate:icons`
3. Build:
   - `npm run build`
4. Load in Chrome:
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked**
   - Select the `dist/` folder (**not** the project root / `src/`)

## Where to change name/icons

- Extension name/description/version: `manifest.json`
- Source SVG icon: `assets/icon.svg`
- Regenerate PNG icons: `npm run generate:icons` (outputs to `public/icons/`)

## No history/logging

Smart Auto Refresh does **not** store refresh timestamps or any refresh history UI. It stores only configuration and (when needed) an in-session per-tab refresh counter for “stop after N”.

## License

MIT. See `LICENSE`.
