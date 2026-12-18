// Run only against a local, disposable collection.
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
const base = new URL(process.argv[2]);
if (base.hostname !== "127.0.0.1") throw Error("Use a local test instance");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const name = "Quick-" + randomUUID().slice(0, 8);
try {
  const p = await browser.newPage({ viewport: { width: 1160, height: 800 } });
  p.setDefaultTimeout(6500);
  await p.goto(base.href);
  await p.getByRole("button", { name: "添加资源", exact: true }).click();
  await p.getByLabel("LinksURL0").fill(base.href);
  await p.getByPlaceholder("例如 GitLab").fill(name);
  await p.getByText("添加环境").click();
  await p.getByLabel("LinksLabel1").fill("测试环境");
  const target = new URL("?env=testing", base);
  await p.getByLabel("LinksURL1").fill(target.href);
  await p.getByText("保存资源").click();
  const card = p.locator("article").filter({ hasText: name });
  for (const view of ["方块", "平铺", "列表"]) {
    await p.getByTitle(view, { exact: true }).click();
    await card.hover();
    const link = card.getByRole("link", { name: /测试环境/ });
    await link.hover();
    await p.waitForTimeout(300);
    const popup = p.waitForEvent("popup");
    await link.click();
    const next = await popup;
    await next.waitForURL(target.href);
    await next.getByRole("button", { name: "添加资源", exact: true }).click();
    await next.locator("dialog").waitFor();
    console.log(view, next.url());
    await next.close();
    await p.keyboard.press("Escape");
    await card.locator("aside").waitFor({ state: "hidden" });
  }
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 810 },
    hasTouch: true,
    isMobile: true,
  });
  await mobile.goto(base.href);
  const compact = mobile.locator("article").filter({ hasText: name });
  await compact.getByTitle("查看环境、文档和笔记").tap();
  await compact.getByRole("link", { name: /测试环境/ }).waitFor();
  console.log("Touch", await compact.locator("aside").boundingBox());
  await mobile.close();
  await card.getByTitle("编辑资源").click();
  await p.getByText("删除", { exact: true }).click();
  await p.getByText("确认删除？").click();
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.reload();
  await p.getByRole("button", { name: "添加资源", exact: true }).waitFor();
  console.log("Remaining", await p.locator("article").count());
} finally {
  await browser.close();
}
