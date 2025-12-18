# Screenshots Guide

This repo includes docs-friendly screenshot placeholders (SVG) so the Markdown guides render nicely out of the box.
Replace them with real screenshots (PNG) any time.

## Where screenshots live

- Folder: `docs/screenshots/`
- Referenced from: `docs/USER_GUIDE.md`

## Recommended screenshot set (filenames)

- `popup-basic.png` — Popup with interval presets + Start
- `popup-advanced.png` — Popup with Advanced accordion open
- `settings-general.png` — Settings (General section)
- `settings-advanced.png` — Settings (Advanced section)
- `restricted-page.png` — Popup showing “Can’t run on this page”
- `badge-countdown.png` — Extension icon showing the badge countdown (pinned)

The repo also includes matching placeholder SVGs with the same names (but `.svg`) in `docs/screenshots/`.

## How to capture clean screenshots

1. Load the extension from `dist/` (unpacked).
2. Open `chrome://extensions` and copy the extension ID.
3. Open the extension pages in a tab:
   - Home: `chrome-extension://<EXT_ID>/home.html`
   - Popup: `chrome-extension://<EXT_ID>/popup.html` (useful for screenshots)
   - Settings: `chrome-extension://<EXT_ID>/options.html`
4. Use a consistent window size and zoom:
   - Zoom: 100%
   - Theme: Light (or Dark), but keep it consistent across images
5. Save screenshots as PNG into `docs/screenshots/` using the filenames above.

Tip: If you want the badge screenshot, pin the extension icon to the toolbar and wait for the countdown to appear.

## Updating docs

- After adding real screenshots, keep the filenames the same so links in the Markdown remain valid.
- If you change filenames, update `docs/USER_GUIDE.md`.
