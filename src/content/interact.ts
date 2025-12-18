type Now = () => number;

function isEditable(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return false;
}

export function createInteractionTracker(now: Now) {
  let idleDelayMs = 3000;
  let lastInteractionAtMs = 0;
  let installed = false;

  function bump() {
    lastInteractionAtMs = now();
  }

  function install(idleDelaySeconds: number) {
    idleDelayMs = Math.max(0, Math.floor(idleDelaySeconds * 1000));
    if (installed) return;
    installed = true;

    const passive: AddEventListenerOptions = { passive: true };
    window.addEventListener("scroll", bump, passive);
    window.addEventListener("wheel", bump, passive);
    window.addEventListener("mousemove", (e) => {
      if (e.buttons) bump();
    }, passive);
    window.addEventListener("mousedown", bump, passive);
    window.addEventListener("mouseup", bump, passive);
    window.addEventListener("keydown", bump, passive);
    window.addEventListener("pointerdown", bump, passive);
    window.addEventListener("pointerup", bump, passive);
    document.addEventListener("selectionchange", bump, passive);
  }

  function isActive(): boolean {
    const active = document.activeElement;
    if (isEditable(active)) return true;
    return now() - lastInteractionAtMs < idleDelayMs;
  }

  return { install, isActive };
}

