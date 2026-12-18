// Only run against a disposable local stack. No request interception.
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";

const url = new URL(process.argv[2]);
if (url.hostname !== "127.0.0.1") throw Error("Use a local test instance");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const demo = process.argv[3] === "demo";
try {
  for (const width of [1366, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    page.setDefaultTimeout(6000);
    const name = "Mochi-" + randomUUID().slice(0, 8);
    const title = "上线手册 " + name;
    const token = "SRE" + randomUUID().slice(0, 6);
    const body =
      "发布流程。".repeat(30) + "先进入用户设置，再申请测试权限 " + token;
    const button = (text) =>
      page.getByRole("button", { name: text, exact: true });
    const search = page.getByRole("combobox", { name: "全局搜索" });
    const field = (s) => page.getByLabel(s, { exact: true });
    const dialog = page.getByRole("dialog");
    const option = page.getByRole("option").filter({ hasText: name });
    const call = async (query) => {
      const response = await page.request.post(
        new URL("api/search", url).href,
        { headers: { "X-Mochi": "1" }, data: { query } },
      );
      if (!response.ok()) throw Error("search: " + response.status());
      return response.json();
    };
    await page.goto(url.href);
    await button("添加资源").click();
    await field("LinksURL0").fill("https://example.org");
    await page.getByPlaceholder("例如 GitLab").fill(name);
    await page.getByPlaceholder("选择或新建").fill("研发");
    await button("添加文档").click();
    await field("DocsLabel0").fill(title);
    await field("DocsURL0").fill("https://example.org/manual");
    await button("添加正文").click();
    await field("文档正文1").fill(body);
    await button("保存资源").click();
    await page.locator("article").filter({ hasText: name }).waitFor();
    await page.reload();
    await search.fill("用户设置");
    await option.waitFor();
    await page.getByRole("option", { name: "用户设置", exact: true }).waitFor();
    if (!demo) {
      const resp = await call("用户设置");
      if (
        !resp.matches.some(
          (m) =>
            m.title === name && m.document === 0 && m.snippet.includes(token),
        ) ||
        !resp.actions.some((a) => a.id === "settings")
      )
        throw Error("Missing saved text or route");
      for (const q of [
        "研发 上手册",
        token.toLowerCase(),
        "上手册",
        "ＳＲＥ" + token.slice(3),
      ]) {
        if (!(await call(q)).matches.some((m) => m.title === name))
          throw Error("Missing " + q);
      }
    }
    if (process.env.SHOT)
      await page.screenshot({ path: process.env.SHOT + width + ".png" });
    if (width < 500) await option.tap();
    else {
      await search.press("ArrowDown");
      await search.press("Enter");
    }
    await dialog.getByText(title, { exact: true }).waitFor();
    await dialog.locator(".reading").filter({ hasText: token }).waitFor();
    await button("关闭").click();
    await search.fill("/settings");
    await search.press("Enter");
    await page.getByRole("dialog", { name: "用户设置" }).waitFor();
    await button("深色").click();
    await button("关闭").click();
    await page.reload();
    await page.locator("html.dark").waitFor();
    await search.fill("研发 上手册");
    await option.click();
    await dialog.getByText(title, { exact: true }).waitFor();
    await dialog.getByRole("button", { name: "编辑资源", exact: true }).click();
    await button("编辑正文").click();
    await field("文档正文1").fill("修改后的正文 " + name);
    await button("保存资源").click();
    await dialog.waitFor({ state: "hidden" });
    await page.reload();
    await search.fill("修改后的正文 " + name);
    await option.waitFor();
    if (!demo && (await call(token)).total)
      throw Error("Stale match after edit");
    await search.press("Escape");
    await page
      .locator("article")
      .filter({ hasText: name })
      .getByTitle("编辑资源")
      .click();
    await button("删除").click();
    await button("确认删除？").click();
    await dialog.waitFor({ state: "hidden" });
    await page.reload();
    await button("添加资源").waitFor();
    if (!demo && (await call(name)).total)
      throw Error("Stale match after removal");
    if (await page.locator("article").filter({ hasText: name }).count())
      throw Error("Removed item visible");
    console.log(
      width,
      "saved, reloaded, searched, navigated, edited, removed",
      name,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
