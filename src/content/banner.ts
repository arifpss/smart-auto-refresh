type BannerAction = {
  label: string;
  onClick: () => void;
};

type BannerPayload = {
  title: string;
  message: string;
  action?: BannerAction;
};

export function createBanner() {
  let root: HTMLElement | null = null;
  let titleEl: HTMLElement | null = null;
  let messageEl: HTMLElement | null = null;
  let actionBtn: HTMLButtonElement | null = null;
  let closeBtn: HTMLButtonElement | null = null;

  function ensure() {
    if (root) return;
    root = document.createElement("div");
    root.className = "sar-banner";
    root.setAttribute("role", "status");
    root.innerHTML = `
      <div class="sar-banner__content">
        <div class="sar-banner__title"></div>
        <div class="sar-banner__message"></div>
      </div>
      <div class="sar-banner__actions">
        <button class="sar-banner__btn sar-banner__btn--action" type="button"></button>
        <button class="sar-banner__btn sar-banner__btn--close" type="button" aria-label="Dismiss">✕</button>
      </div>
    `;
    document.documentElement.appendChild(root);
    titleEl = root.querySelector(".sar-banner__title");
    messageEl = root.querySelector(".sar-banner__message");
    actionBtn = root.querySelector(".sar-banner__btn--action");
    closeBtn = root.querySelector(".sar-banner__btn--close");
    closeBtn?.addEventListener("click", hide);
  }

  function show(payload: BannerPayload) {
    ensure();
    if (!root || !titleEl || !messageEl || !actionBtn) return;
    titleEl.textContent = payload.title;
    messageEl.textContent = payload.message;
    if (payload.action) {
      actionBtn.textContent = payload.action.label;
      actionBtn.style.display = "inline-flex";
      const handler = () => payload.action?.onClick();
      actionBtn.onclick = handler;
    } else {
      actionBtn.style.display = "none";
      actionBtn.onclick = null;
    }
    root.classList.add("sar-banner--visible");
  }

  function hide() {
    if (!root) return;
    root.classList.remove("sar-banner--visible");
  }

  return { show, hide };
}

