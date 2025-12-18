const ICON_URL = "icons/icon128.png";

type NotificationsApi = typeof chrome.notifications;

function getNotificationsApi(): NotificationsApi | null {
  // The notifications API can be absent until the optional permission is granted.
  // Guard all usage to keep the service worker stable.
  const api = (chrome as unknown as { notifications?: NotificationsApi }).notifications;
  return api ?? null;
}

function notificationIdForTab(tabId: number): string {
  return `sar:${tabId}:${Date.now()}`;
}

export async function canNotify(): Promise<boolean> {
  if (!getNotificationsApi()) return false;
  return chrome.permissions.contains({ permissions: ["notifications"] });
}

export async function notifyTab(tabId: number, title: string, message: string): Promise<void> {
  const notifications = getNotificationsApi();
  if (!notifications) return;
  if (!(await canNotify())) return;
  const id = notificationIdForTab(tabId);
  notifications.create(id, {
    type: "basic",
    iconUrl: ICON_URL,
    title,
    message,
    priority: 1,
  });
}

export function initNotifications() {
  const notifications = getNotificationsApi();
  if (!notifications) return;
  notifications.onClicked.addListener((id) => {
    const parts = id.split(":");
    if (parts.length < 3) return;
    const tabId = Number(parts[1]);
    if (!Number.isFinite(tabId)) return;
    void chrome.tabs.update(tabId, { active: true });
  });
}
