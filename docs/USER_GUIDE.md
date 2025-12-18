# User Guide

## Screenshots

This guide references screenshots in `docs/screenshots/`. The repo includes placeholder SVGs you can replace with real PNG screenshots:

- Popup (basic): `docs/screenshots/popup-basic.svg`
- Popup (advanced): `docs/screenshots/popup-advanced.svg`
- Settings (general): `docs/screenshots/settings-general.svg`
- Settings (advanced): `docs/screenshots/settings-advanced.svg`
- Restricted pages: `docs/screenshots/restricted-page.svg`
- Badge countdown: `docs/screenshots/badge-countdown.svg`

## Basic mode (Popup)

1. Open the page you want to refresh.
2. Click the Smart Auto Refresh icon.
3. Choose an interval preset or enter a custom interval (minimum 5 seconds).
4. Click **Start**.

![Popup (basic) placeholder](./screenshots/popup-basic.svg)

While running:
- The status pill shows **Running** and the popup shows a countdown to the next refresh.
- If you type, click/drag, scroll, or select text, the countdown pauses and resumes after a short idle delay.
- Scroll position is restored after reload (if enabled).

### Advanced mode (Popup)

Enable **Advanced Mode** in Settings to reveal the advanced accordion in the popup.

![Popup (advanced) placeholder](./screenshots/popup-advanced.svg)

### Settings

![Settings (general) placeholder](./screenshots/settings-general.svg)

![Settings (advanced) placeholder](./screenshots/settings-advanced.svg)

## Scope: “This URL” vs “This domain”

- **This URL**: refresh runs only while the URL stays exactly the same. If the page changes the URL (including SPAs), the refresh stops with a friendly message.
- **This domain**: refresh continues across navigation within the same hostname.

## Advanced mode

Enable **Advanced Mode** in Settings to reveal:
- Jitter, hard refresh, stop conditions
- Keyword detection actions (banner, highlight, notification, sound, focus, stop)
- Auto-click (safety gated)
- Scheduling (delay or time of day)
- Remember per-site settings (domain defaults)

### Example: “Notify me when ‘In stock’ appears”
1. Enable Advanced Mode in Settings.
2. In the popup → Advanced → Keyword detection:
   - Enable detection
   - Keyword: `In stock`
   - Mode: Keyword present
   - Actions: Notification + (optional) Sound + Stop
3. Click **Start**.
4. If you enabled notifications for the first time, grant the permission when prompted.

### Example: “Stop after 20 refreshes”
Popup → Advanced → Stop conditions:
- Set **Stop after N refreshes** to `20`

### Auto-click safety
Auto-click always requires per-tab confirmation and runs at most once per detection event, with a cooldown.

## Restricted pages
Chrome pages (`chrome://`), the Chrome Web Store, and other extension pages cannot be controlled. The popup will explain when Smart Auto Refresh can’t run on a page.

![Restricted page placeholder](./screenshots/restricted-page.svg)

## Badge countdown

When running, the extension icon badge shows the seconds remaining until the next refresh (pin the extension to the toolbar to see it).

![Badge countdown placeholder](./screenshots/badge-countdown.svg)
