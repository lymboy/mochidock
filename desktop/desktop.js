// Loaded only in local window mode. A normal browser keeps its standard
// link, download and context-menu behaviour even on the same loopback port.
(() => {
  const key = document.currentScript.dataset.key;
  const channel =
    window.chrome?.webview ?? window.webkit?.messageHandlers?.external;
  if (!channel?.postMessage || window !== window.top) return;
  const send = (action, value) =>
    channel.postMessage(JSON.stringify({ key, action, value }));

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
