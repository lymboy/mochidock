// Wails injects this after each main-frame navigation on macOS only.
(() => {
  if (document.getElementById("mac-window-style")) return;
  const style = document.createElement("style");
  style.id = "mac-window-style";
  style.textContent = `
    :root { --window-bar: 54px; scroll-padding-top: var(--window-bar); }
    #root > header {
      position: sticky;
      top: 0;
      z-index: 6;
      -webkit-user-select: none;
    }
    #root > header nav {
      width: 100%;
      height: var(--window-bar);
      padding-left: max(104px, (100% - 1200px) / 2);
      padding-right: max(4%, (100% - 1200px) / 2);
      gap: 32px;
    }
    #root .batch { top: calc(var(--window-bar) + 8px); }
    #root .brand { font-size: 20px; }
    #root .brand img { width: 36px; flex: none; }
    #root .brand span { min-width: 0; }
    #root nav .primary { padding-block: 9px; }
    @media (max-width: 570px) {
      #root nav .add-resource { font-size: 0; gap: 0; padding: 9px; }
      #root nav .tools { gap: 2px; }
      #root .brand { font-size: 17px; }
      #root .brand img { width: 30px; }
      #root > header nav { padding-left: 96px; padding-right: 10px; }
    }
    @media (max-width: 420px) {
      #root .brand span { display: none; }
    }
    /* Keep the system controls clear even when a short window scrolls. */
    body:has(> main) {
      height: 100svh;
      padding-top: var(--window-bar);
      overflow: hidden;
    }
    body > main {
      max-height: 100%;
      min-height: 0;
      overflow-y: auto;
    }
  `;
  document.head.appendChild(style);

  // The whole title area cannot be a native drag strip: that would steal
  // clicks from the workspace switcher, account and resource controls.
  document.addEventListener("mousedown", (event) => {
    if (event.button !== 0 || event.ctrlKey || event.defaultPrevented) return;
    const target = event.target;
    if (target.closest("button, a, input, select, textarea, dialog")) return;
    const toolbar = target.closest("#root > header");
    const account =
      target === document.body && document.querySelector("body > main");
    if (!toolbar && !account) return;
    event.preventDefault();
    window.webkit.messageHandlers.external.postMessage(
      event.detail === 2 ? "wails:drag:doubleclick" : "wails:drag",
    );
  });
})();
