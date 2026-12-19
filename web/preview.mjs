// Requires the real preview backend and public DNS on an isolated instance.
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";

const base = new URL(process.argv[2]);
if (base.hostname !== "127.0.0.1") throw Error("Use a local test instance");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const target = "https://example.org/";
try {
  for (const width of [1366, 390]) {
    const mobile = width < 500;
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    page.setDefaultTimeout(10000);
    const previews = [];
    const isPreview = (r) => r.url().endsWith("/api/preview");
    page.on("request", (r) => {
      if (isPreview(r)) previews.push(r.postData());
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const url = page.getByLabel("LinksURL0", { exact: true });
    const name = page.getByPlaceholder("例如 GitLab");
    const description = page.getByPlaceholder("用一句话记录它的用途");
    const label = "资源-" + randomUUID().slice(0, 8);
    await page.goto(base.href);
    await button("添加资源").click();
    if (mobile) {
      await url.pressSequentially(target, { delay: 24 });
    } else {
      await page
        .context()
        .grantPermissions(["clipboard-write", "clipboard-read"]);
      await page.evaluate(
        (text) => navigator.clipboard.writeText(text),
        target,
      );
      await url.focus();
      await page.keyboard.press("ControlOrMeta+v");
    }
    await page.locator('input[value="Example Domain"]').waitFor();
    await button("添加环境").click();
    await page.getByLabel("LinksURL1").fill("https://example.org/staging");
    await page.getByLabel("LinksLabel1").fill("测试");
    await button("添加文档").click();
    await page.getByLabel("DocsURL0").fill("https://example.org/manual");
    await page.getByLabel("DocsLabel0").fill("指南");
    await url.fill("http://127.0.0.1:8080/intranet");
    await name.focus();
    if ((await name.inputValue()) !== "127.0.0.1")
      throw Error("Old title remained after URL change");
    const loading = page.waitForRequest(isPreview);
    const received = page.waitForResponse(isPreview);
    await url.fill(target + "?view=second");
    await url.blur();
    await loading;
    await name.fill(label);
    await description.fill("手动输入");
    const response = await received;
    if (!response.ok()) throw Error("Public metadata could not be fetched");
    await page.locator(".preview-status:empty").waitFor({ state: "attached" });
    if ((await name.inputValue()) !== label) throw Error("User edit lost");
    if (previews.length !== 2)
      throw Error("Unexpected requests " + previews.length);
    await button("保存资源").click();
    const card = page.locator("article").filter({ hasText: label });
    await card.waitFor();
    await page.reload();
    await card.getByTitle("编辑资源").click();
    if (
      (await description.inputValue()) !== "手动输入" ||
      (await url.inputValue()) !== target + "?view=second"
    )
      throw Error("Saved fields missing");
    const started = page.waitForRequest(isPreview);
    await url.fill(target + "?view=third");
    await started;
    await url.fill("http://localhost:8080");
    await button("保存资源").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await page.reload();
    await card.getByTitle("编辑资源").click();
    if (
      (await url.inputValue()) !== "http://localhost:8080" ||
      previews.length !== 3
    )
      throw Error("Incorrect replacement or extra preview");
    await button("删除").click();
    await button("确认删除？").click();
    await card.waitFor({ state: "detached" });
    console.log(
      width,
      "auto-fill, manual edits, cancellation, save, reload and cleanup OK",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
