export async function requestNotificationsPermission(): Promise<boolean> {
  const granted = await chrome.permissions.request({ permissions: ["notifications"] });
  return granted;
}

export async function requestHostPermissions(origins: string[]): Promise<boolean> {
  if (!origins.length) return false;
  try {
    const granted = await chrome.permissions.request({ origins });
    return granted;
  } catch {
    // If the manifest doesn't declare optional_host_permissions, Chrome throws.
    return false;
  }
}

export async function hasHostPermissions(origins: string[]): Promise<boolean> {
  if (!origins.length) return false;
  try {
    return await chrome.permissions.contains({ origins });
  } catch {
    return false;
  }
}
