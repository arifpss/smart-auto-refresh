# Development

## Prerequisites
- Node.js 20+ (Node 22 works)

## Commands
- `npm i`
- `npm run generate:icons`
- `npm run dev` (watch build)
- `npm run build`
- `npm run test`
- `npm run lint`
- `npm run format`

## Loading unpacked
Build outputs to `dist/`. Load `dist/` in `chrome://extensions` → **Load unpacked**.

## Docs & screenshots

- Feature overview: `docs/FEATURES.md`
- Screenshot workflow: `docs/SCREENSHOTS.md`

## Folder layout
- `src/background`: service worker + privileged APIs (reload bypass cache, notifications, permissions)
- `src/content`: refresh engine (timers, interaction pausing, detection)
- `src/popup`: action popup UI
- `src/options`: options/settings UI
- `src/home`: internal Home page (guide + links)
- `src/shared`: types, storage, validators, utilities

## Debugging tips
- Service worker: `chrome://extensions` → your extension → **Service worker** link.
- Content script: open DevTools on the target tab and check the Console.
- If a page can’t be controlled (Chrome pages / Web Store), the popup shows a friendly explanation.

## Adding features safely
- Avoid new permissions unless strictly needed.
- Keep all code bundled locally (no CDNs).
- Add tests for schema changes (migrations) and validators.
