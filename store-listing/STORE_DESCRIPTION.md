# Smart Auto Refresh — Chrome Web Store Listing

## Listing Basics
- **Name:** Smart Auto Refresh
- **Publisher:** eArif
- **Author:** Arifur Rahman
- **Website:** https://earif.com
- **Contact:** https://earif.com/contact

## Short Description (≤132 chars)
Auto-refresh pages with smart pauses, scroll restore & keyword alerts. Privacy-first: no tracking, no ads, no logs.

## Long Description
Smart Auto Refresh helps you automatically refresh the current page at a safe interval, without extra permissions or tracking.

### Basic Mode (Popup)
- Start/Stop auto-refresh for the **current tab**
- Quick presets + custom seconds input (minimum 5 seconds)
- Clear running status + countdown to the next refresh
- Optional icon badge countdown (so you can close the popup and still see time remaining)
- Pause while you interact with the page (typing/clicking/scrolling), then resume after a short idle delay
- Restore scroll position after refresh
- Scope control: refresh **this URL only** or the **entire domain**
- Friendly “Can’t run here” messaging for restricted pages (chrome://, Chrome Web Store, etc.)

### Advanced Mode (Settings + Popup Accordion)
- Randomized interval (jitter)
- Hard refresh (bypass cache)
- Stop conditions (stop after N refreshes, or after X minutes)
- Tab visibility rules (only when active, or allow background refresh with throttling warning)
- Keyword/text detection:
  - keyword present / missing
  - scan visible text or full HTML
  - actions: banner, highlight, sound, stop, focus tab, desktop notification
- Safety‑gated auto‑click actions (runs only after explicit per‑tab confirmation)
- Scheduling (start after delay, or at a time of day)
- Profiles (named configurations) + Import/Export (versioned JSON with validation)
- Optional per‑site defaults (“Remember settings for this site”)

### What Smart Auto Refresh Does NOT Do
- **No tracking or analytics**
- **No ads**
- **No refresh history logs** (no stored refresh timestamps or browsing history)
- **No remote code** (no external CDNs; everything is bundled locally)

### Permissions (Why They’re Needed)
- **storage**: saves your settings locally on your device
- **activeTab**: runs only on the tab you’re actively using when you click the extension
- **scripting**: injects the refresh engine into the current page on demand
- **Optional:** notifications (only if you enable desktop notifications for keyword alerts)
