// Run only against a dedicated local test instance.
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
const url = new URL(process.argv[2]);
if (url.hostname !== "127.0.0.1") throw Error("Use a local test instance");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const page = await browser.newPage();
page.setDefaultTimeout(6000);
page.on("pageerror", console.error);
const name = "Mochi-" + randomUUID().slice(0, 8);
const button = (text) => page.getByRole("button", { name: text, exact: true });
const field = (label) => page.getByLabel(label, { exact: true });
try {
  await page.goto(url.href);
  await button("添加资源").click();
  await field("LinksURL0").fill("https://example.org");
  await field("LinksLabel0").fill("生产");
  if (process.env.PARSE) {
    await page.getByTitle("解析网址").click();
    await page.locator('input[value="Example Domain"]').waitFor();
  }
  await page.getByPlaceholder("例如 GitLab").fill(name);
  await button("添加环境").click();
  await field("LinksLabel1").fill("测试");
  await field("LinksURL1").fill("https://example.net");
  await button("添加文档").click();
  await field("DocsLabel0").fill("使用说明");
  await field("DocsURL0").fill("https://example.com/guide");
  await page.getByPlaceholder("选择或新建").fill("研发");
  await page.getByPlaceholder("用逗号或空格分隔").fill("代码,管理");
  await button("保存资源").click();
  const card = page.locator("article").filter({ hasText: name });
  await card.getByTitle("切换收藏").click();
  await card.locator(".star").waitFor();
  await card.getByTitle("编辑资源").click();
  await page.locator("textarea").fill("先连接 VPN");
  await button("保存资源").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await button("收藏").click();
  await page.getByPlaceholder(/搜索名称/).fill("VPN");
  await page.getByLabel("筛选标签").selectOption("代码");
  for (const mode of ["平铺", "列表", "方块"])
    await page.getByTitle(mode, { exact: true }).click();
  await card.getByTitle("查看环境、文档和笔记").click();
  console.log(
    name,
    await card.innerText(),
    await card
      .locator("aside a")
      .evaluateAll((nodes) => nodes.map((n) => n.href)),
  );
  if (process.env.HOLD) await page.waitForTimeout(Number(process.env.HOLD));
  await card.getByTitle("编辑资源").click();
  await button("删除").click();
  await button("确认删除？").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await page.reload();
  await button("添加资源").waitFor();
  console.log("Remaining", await page.locator("article").count());
} finally {
  await browser.close();
}
