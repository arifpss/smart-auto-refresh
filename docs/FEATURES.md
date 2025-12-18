# Features (Smart Auto Refresh)

Smart Auto Refresh is a free, privacy-first auto refresh tool designed for reliability on Chrome Manifest V3.

## Basic mode (Popup)

- Start/Stop auto-refresh for the current tab
- Interval presets + custom seconds input (minimum 5s)
- Clear status: Running/Stopped, interval, countdown
- Badge countdown on the extension icon (seconds remaining)
- Pause-on-interaction:
  - pauses while typing in inputs/textareas/contenteditable
  - pauses during active interaction (scrolling, dragging, selecting)
  - resumes after an idle delay
- Scroll position restore after reload
- Scope control:
  - **This URL** (default): stops if the URL changes
  - **This domain**: continues across navigation in the same hostname

## Advanced mode (Enable in Settings)

- Randomized interval (jitter)
- Hard refresh (bypass cache) using `chrome.tabs.reload({ bypassCache: true })`
- Stop conditions:
  - Stop after N refreshes (in-session count per tab)
  - Stop after duration (minutes)
- Visibility conditions:
  - Refresh only when tab is active
  - Refresh even in background (default ON, with throttling warning)
- Keyword/Text detection:
  - Keyword present / missing
  - Visible text / HTML source
  - Case sensitivity
  - Actions: banner, highlight, sound, notification (optional), focus tab, stop, auto-click
- Auto-click (safety gated; requires per-tab confirmation + cooldown)
- Scheduling:
  - Start after delay
  - Start at a specific time of day
- Profiles + Import/Export (versioned JSON)
- Optional persistence:
  - Remember settings for a site (domain defaults)
  - Auto-resume on browser startup (optional site permissions)

## What it does NOT do

- No tracking/analytics
- No remote code or external CDNs
- No refresh history UI and no stored per-refresh logs

