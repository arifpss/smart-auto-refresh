const badgeBg = "#1c2a44";

export async function setBadge(tabId: number, text: string) {
  await chrome.action.setBadgeBackgroundColor({ tabId, color: badgeBg });
  await chrome.action.setBadgeText({ tabId, text });
}

export async function clearBadge(tabId: number) {
  await chrome.action.setBadgeText({ tabId, text: "" });
}

