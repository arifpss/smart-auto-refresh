const KEY = "__smart_auto_refresh_scroll__";

export function saveScrollForReload() {
  try {
    const payload = {
      x: window.scrollX,
      y: window.scrollY,
      at: Date.now(),
    };
    sessionStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function restoreScrollIfNeeded() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return;
    sessionStorage.removeItem(KEY);
    const payload = JSON.parse(raw) as { x: number; y: number; at: number };
    if (!payload || typeof payload.x !== "number" || typeof payload.y !== "number") return;
    // Try a few times to handle lazy layouts.
    const x = payload.x;
    const y = payload.y;
    const attempts = 6;
    for (let i = 0; i < attempts; i++) {
      window.setTimeout(() => window.scrollTo(x, y), i * 250);
    }
  } catch {
    // ignore
  }
}

