// Writes a new space in an isolated local instance. Never run on personal data.
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

const url = new URL(process.argv[2]);
if (url.hostname !== "127.0.0.1")
  throw Error("Local disposable instance required");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const suffix = randomUUID().slice(0, 8),
  space = "研发-" + suffix,
  name = "工具-" + suffix;
const headers = { "X-Mochi": "1" };
const demo = process.argv.includes("--demo");
const html = Buffer.from(`<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
<DT><H3>学习资料</H3>
<DL><p>
<DT><H3>后端</H3>
<DL><p>
<DT><A HREF="https://example.org/${suffix}">${name} &amp; Go</A>
<DT><A HREF="https://example.org/${suffix}">重复</A>
<DT><A HREF="file:///unused">本地文件</A>
</DL><p>
<DT><H3>前端</H3>
<DL><p>
<DT><A HREF="https://example.net/${suffix}?ref=private">页面-${suffix}</A>
</DL><p>
</DL><p>
</DL><p>`);
const p = await browser.newPage({ viewport: { width: 1300, height: 850 } });
p.setDefaultTimeout(6500);
const button = (name) => p.getByRole("button", { name, exact: true });
const field = (name) => p.getByLabel(name, { exact: true });
const card = p.locator("article").filter({ hasText: name });
const dialog = p.getByRole("dialog");
const file = async (buffer, ext = "html") =>
  field("选择导入文件").setInputFiles({
    name: "bookmarks." + ext,
    mimeType: ext === "html" ? "text/html" : "application/json",
    buffer,
  });
const download = async (format) => {
  const pending = p.waitForEvent("download");
  await dialog
    .getByRole("button", { name: new RegExp("导出 " + format) })
    .click();
  return readFile(await (await pending).path());
};
const api = async (path, method = "GET", data) =>
  p.request.fetch(new URL("api/" + path, url).href, { headers, method, data });
const snapshot = async () => (await api("library")).json();
async function create(title) {
  await button("工作空间").click();
  await field("空间名称").fill(title);
  await button("新建空间").click();
  await dialog.waitFor({ state: "hidden" });
}
async function shot(title) {
  if (process.env.SHOT)
    await p.screenshot({ path: process.env.SHOT + title + ".png" });
}
try {
  await p.goto(url.href);
  await create(space);
  await button("导入与导出").click();
  await file(html);
  await dialog.getByText(/预计新增 2 项/).waitFor();
  await button("确认导入").click();
  await card.waitFor();
  await p.reload();
  await card.waitFor();
  await button("目录").click();
  await p.locator(".branches button").filter({ hasText: "学习资料" }).click();
  await p.getByLabel("包含子目录").check();
  await card.waitFor();
  await shot("folders");
  await p.locator(".branches button").filter({ hasText: "后端" }).click();
  await card.getByTitle("编辑资源").click();
  await p.locator("textarea").fill("仅供备份 " + suffix);
  await button("保存资源").click();
  await dialog.waitFor({ state: "hidden" });
  await p.locator(".groups button").first().click();
  await p
    .locator("article")
    .filter({ hasText: "页面-" + suffix })
    .waitFor();
  await button("导入与导出").click();
  await button("导出").click();
  await shot("export");
  const exported = await download("HTML");
  if (
    !exported.includes("后端") ||
    !exported.includes(name) ||
    exported.includes("ref=private") ||
    exported.includes("仅供备份")
  )
    throw Error("Unexpected HTML contents");
  await field("导出范围").selectOption("full");
  const backup = await download("JSON");
  const saved = JSON.parse(backup).items.find((i) => i.Name.startsWith(name));
  if (
    saved.Notes !== "仅供备份 " + suffix ||
    saved.Group !== "后端" ||
    saved.Parents[0] !== "学习资料"
  )
    throw Error("Backup lost note or folder");
  await button("关闭").click();
  if (!demo) {
    const snap = await snapshot();
    const stored = snap.Items.find((i) => i.ID === saved.ID);
    const wrong = { ...stored, Version: stored.Version + 2 };
    const trial = { ...stored, ID: randomUUID(), Version: 0 };
    const conflict = await api("library", "PUT", {
      ...snap,
      Items: [trial, wrong],
    });
    const again = await snapshot();
    if (
      conflict.status() !== 409 ||
      again.Items.some((i) => i.ID === trial.ID) ||
      again.Version !== snap.Version
    )
      throw Error("Partial transaction committed");
  }
  await button("工作空间").click();
  await p.getByTitle("归档 " + space).click();
  await button("确认归档").click();
  await dialog.waitFor({ state: "hidden" });
  await button("工作空间").click();
  await p.locator(".shelf-link").filter({ hasText: "全部空间" }).click();
  await card.waitFor({ state: "hidden" });
  if (!demo) {
    const hits = async (archived) =>
      (await api("search", "POST", { query: name, archived })).json();
    if (
      (await hits(false)).matches.some((h) => h.id === saved.ID) ||
      !(await hits(true)).matches.some((h) => h.id === saved.ID)
    )
      throw Error("Archived search scope mismatch");
  }
  await button("包含已归档").click();
  await card.waitFor();
  await button("工作空间").click();
  await p.getByTitle("恢复 " + space).click();
  await dialog.waitFor({ state: "hidden" });
  await p.setViewportSize({ width: 390, height: 830 });
  await create("迁移-" + suffix);
  await button("导入与导出").click();
  await file(exported);
  await dialog.getByText(/预计新增 1 项/).waitFor();
  await shot("phone");
  await button("确认导入").click();
  await card.waitFor();
  await button("导入与导出").click();
  await file(backup, "json");
  await dialog.getByText(/重复 [1-9]/).waitFor();
  await p.getByLabel(/按备份/).uncheck();
  await dialog.getByText(/预计新增/).waitFor();
  await button("确认导入").click();
  await dialog.waitFor({ state: "hidden" });
  await p.reload();
  await card.waitFor();
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    throw Error("Overflow");
  await button("多选").click();
  await button("选择 " + name + " & Go").click();
  await button("移动").click();
  await field("目标空间").selectOption("default");
  await button("确认移动").click();
  await dialog.waitFor({ state: "hidden" });
  await card.waitFor();
  await p.reload();
  await card.waitFor();
  if (!demo) {
    const after = await snapshot();
    if (
      !after.Items.some(
        (i) => i.Name.startsWith(name) && i.Space === "default" && !i.Group,
      )
    )
      throw Error("Move missing");
  }
  console.log(
    "HTML import, duplicate filtering, nested folders, JSON, archive, restore, mobile batch move and reload",
    space,
  );
} catch (e) {
  console.error((await p.locator("body").innerText()).slice(-500));
  throw e;
} finally {
  await browser.close();
}
