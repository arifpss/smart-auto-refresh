# Chrome Web Store Publishing Steps — Smart Auto Refresh 1.0.1

## 1) Prepare the Upload ZIP
- Use the dist-only ZIP at: `release/smart-auto-refresh-1.0.1-dist.zip`
- Confirm `manifest.json` is at the ZIP root (not nested).

## 2) Create / Update the Listing
1. Open Chrome Web Store Developer Dashboard
2. Click **New item** (or open your existing draft)
3. Upload `release/smart-auto-refresh-1.0.1-dist.zip`

## 3) Fill Listing Text
- **Name:** Smart Auto Refresh
- **Publisher:** eArif
- **Website:** https://earif.com
- **Support / Contact:** https://earif.com/contact
- Copy/paste:
  - Short + long descriptions from `store-listing/STORE_DESCRIPTION.md`
  - Attribution snippet from `store-listing/ATTRIBUTION_SNIPPET.md` (if you include attribution in the description)

## 4) Privacy Policy URL
Chrome Web Store requires a public URL.
- Publish `store-listing/PRIVACY_POLICY.md` on:
  - your website (recommended): https://earif.com, or
  - GitHub Pages (acceptable)
- Paste that URL into the dashboard’s **Privacy policy** field.

## 5) Data Disclosure Form
Use `store-listing/DATA_DISCLOSURE_ANSWERS.md` to answer:
- Data collected: none
- Data sold/shared: none
- Purpose: not applicable
- Encryption: not applicable

## 6) Upload Screenshots
Use `store-listing/SCREENSHOT_SHOTLIST.md` as your checklist.
- Recommended size: **1280×800**
- Avoid personal data (emails, orders, addresses, etc.)

## 7) Permissions Review Notes (Recommended)
If the dashboard asks for explanations, use this wording:
- **storage**: saves settings locally
- **activeTab**: runs only on the tab you’re currently using when you click the extension
- **scripting**: injects the refresh engine into the current page on demand
- **optional notifications**: only if user enables desktop notifications for keyword alerts

## 8) Common Rejection Reasons + Fixes
- **Remote code / CDN**: ensure no external scripts/styles are loaded (this project bundles locally).
- **Overly broad host access**: this build does not request host permissions by default.
- **Data collection ambiguity**: keep “no tracking/no analytics/no logs” statements consistent across the listing and `PRIVACY.md`.
- **Broken functionality**: verify Start/Stop, countdown, restricted pages message, and keyword actions before submitting.
- **Permission not gated**: confirm notifications only trigger after the user enables the notifications action and grants permission.

## 9) Final Pre-Submit Checklist
- Load unpacked from `dist/` and verify core flows.
- Rebuild and re-zip if you changed anything after creating the ZIP.
