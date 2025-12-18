import { type BackgroundRequest, type BackgroundResponse, type ThemeMode } from "../shared/types";

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el;
}

async function sendToBackground<T extends BackgroundRequest>(
  msg: T,
): Promise<BackgroundResponse<T>> {
  return chrome.runtime.sendMessage(msg);
}

function applyTheme(theme: ThemeMode) {
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", theme);
  }
}

function openPopupAsTab() {
  void chrome.tabs.create({ url: chrome.runtime.getURL("popup.html") });
}

async function main() {
  (document.getElementById("version") as HTMLElement).textContent =
    chrome.runtime.getManifest().version;

  const root = await sendToBackground({ type: "GET_GLOBALS" });
  applyTheme(root.globals.theme);

  $("openSettings").addEventListener("click", () => chrome.runtime.openOptionsPage());
  $("openSettings2").addEventListener("click", () => chrome.runtime.openOptionsPage());
  $("openPopupTab").addEventListener("click", openPopupAsTab);
  $("openPopupTab2").addEventListener("click", openPopupAsTab);
}

void main().catch((err) => {
  console.error(err);
});

