export function findFirstVisibleMatch(keyword: string, caseSensitive: boolean): HTMLElement | null {
  const needle = caseSensitive ? keyword : keyword.toLowerCase();
  const walker = document.createTreeWalker(document.body ?? document.documentElement, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  // Limit scan to reduce worst-case cost.
  let visited = 0;
  const maxNodes = 4000;

  while ((node = walker.nextNode())) {
    visited++;
    if (visited > maxNodes) break;
    const text = node.textContent ?? "";
    const hay = caseSensitive ? text : text.toLowerCase();
    if (!hay.includes(needle)) continue;
    const el = node.parentElement;
    if (!el) continue;
    if (!el.isConnected) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    return el;
  }
  return null;
}

export function flashOutline(el: HTMLElement) {
  const cls = "sar-flash-outline";
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), 1500);
}
