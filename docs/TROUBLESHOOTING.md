# Troubleshooting

## “Can’t run on this page”
Smart Auto Refresh cannot run on:
- `chrome://` pages
- Chrome Web Store pages
- `chrome-extension://` pages

These restrictions are enforced by Chrome.

## Background tab throttling
Chrome may throttle timers in background tabs, especially with very low intervals. This can cause refreshes to happen later than expected.

Tips:
- Use a longer interval.
- Keep the tab active if you need precise timing.
- Consider enabling “Refresh only when tab is active”.

## SPAs and URL changes
Single-page apps can change the URL without a full reload.
- If scope is **This URL**, Smart Auto Refresh stops when the URL changes.
- Use **This domain** if you want to refresh across navigation in the same hostname.

## Forms and typing
Pause-on-interaction prevents refresh while you’re typing or interacting with the page. If you need uninterrupted refresh, toggle it off for that tab.

## Sound doesn’t play
Some sites block autoplay audio. Try:
- Enabling notifications instead of sound.
- Interacting with the page once (some sites allow audio after interaction).

