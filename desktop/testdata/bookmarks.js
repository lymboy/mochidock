// Loaded only by the Go overlay in desktop/bookmarks.mjs.
window.addEventListener("DOMContentLoaded", () => {
  const find = (selector) => document.querySelector(selector);
  if (find('form[action="/auth/login"]')) {
    find("#password").value = "123456";
    find("form").requestSubmit();
    return;
  }
  let secondary = true;
  const timer = setInterval(() => {
    if (sessionStorage.imported) {
      const star = find('article [title="切换收藏"]');
      if (star) {
        clearInterval(timer);
        star.click();
      }
      return;
    }
    if (find("article")) {
      clearInterval(timer);
      sessionStorage.imported = "true";
      location.reload();
      return;
    }
    if (!find("dialog[open]")) {
      find('[aria-label="导入与导出"]')?.click();
      return;
    }
    const preview = find(".import-preview");
    if (preview?.innerText.includes("预计新增 1 项")) {
      if (secondary) {
        if (!preview.textContent.includes("Other profile")) return;
        secondary = false;
        find(".chosen-source button").click();
      } else if (preview.textContent.includes("Offline <Research>")) {
        find("dialog .primary")?.click();
      }
      return;
    }
    const profile = [...document.querySelectorAll(".profile-list button")].find(
      (b) =>
        b.textContent.includes("Chrome") &&
        b.textContent.includes(secondary ? "资料 2" : "默认资料"),
    );
    profile?.click();
  }, 160);
});
