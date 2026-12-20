// Loaded only in local window mode. A normal browser keeps its standard
// link, download and context-menu behaviour even on the same loopback port.
(() => {
  const key = document.currentScript.dataset.key;
  const channel =
    window.chrome?.webview ?? window.webkit?.messageHandlers?.external;
  if (!key || !channel?.postMessage || window !== window.top) return;
  // This local page supplies its own bridge instead of loading Wails runtime.js.
  // Wails queues ExecJS replies until the main document signals readiness.
  channel.postMessage("wails:runtime:ready");
  const send = (action, value) =>
    channel.postMessage(JSON.stringify({ key, action, value }));

  // Replies expire when the document navigates. No bookmark API is exposed
  // on the HTTP listener or in a regular browser.
  window.mochiBookmarks = (value = "") =>
    new Promise((resolve, reject) => {
      const callback = "mochiBookmarks_" + crypto.randomUUID();
      const timeout = setTimeout(() => {
        delete window[callback];
        reject(new Error("读取超时，请重试或选择离线文件。"));
      }, 15000);
      window[callback] = ({ Sources, Tree, Error: problem }) => {
        clearTimeout(timeout);
        delete window[callback];
        if (problem) reject(new Error(problem));
        else resolve(Sources ?? Tree);
      };
      channel.postMessage(JSON.stringify({ key, action: "browser", value, callback }));
    });

  function open(event) {
    const anchor = event.target.closest('a[target="_blank"]');
    if (!anchor || event.defaultPrevented || event.button > 1) return;
    event.preventDefault();
    if (["http:", "https:"].includes(anchor.protocol))
      send("open", anchor.href);
  }
  document.addEventListener("click", open);
  document.addEventListener("auxclick", open);
  document.addEventListener("dragover", (event) => event.preventDefault());
  document.addEventListener("drop", (event) => event.preventDefault());
  window.addEventListener("mochi:export", (event) => {
    event.preventDefault();
    send(event.detail.format === "html" ? "bookmarks" : "export", event.detail.data);
  });
})();
