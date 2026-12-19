// Runs inside the actual OS WebView. Reload before starring to exercise a
// second authenticated read, not just React state after creating the item.
window.addEventListener("DOMContentLoaded", () => {
  const find = (selector) => document.querySelector(selector);
  if (find('form[action="/auth/login"]')) {
    find("#password").value = "123456";
    find("form").requestSubmit();
    return;
  }
  const fill = (selector, value) => {
    const field = find(selector);
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    ).set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const timer = setInterval(() => {
    const row = find("article");
    if (row?.textContent.includes("Native journey")) {
      clearInterval(timer);
      if (sessionStorage.created) {
        row.querySelector('[title="切换收藏"]').click();
      } else {
        sessionStorage.created = "yes";
        location.reload();
      }
    } else if (find('[aria-label="LinksURL0"]')) {
      if (find('[aria-label="LinksURL0"]').value) return;
      fill('[aria-label="LinksURL0"]', "https://example.org");
      fill('[placeholder="例如 GitLab"]', "Native journey");
      setTimeout(
        () => find('[placeholder="例如 GitLab"]').form.requestSubmit(),
        60,
      );
    } else if (!sessionStorage.created) {
      find('[aria-label="添加资源"]')?.click();
    }
  }, 150);
});
