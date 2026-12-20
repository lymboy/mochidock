// Build the real window with an extra DOM driver, using an isolated Chrome
// profile. A second session exercises offline file import in a normal browser.
import { chromium } from "../web/node_modules/playwright/index.mjs";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";

const dir = import.meta.dirname;
const home = await mkdtemp(resolve(process.argv[2], "bookmarks-"));
const userData = join(
  home,
  process.platform === "darwin"
    ? "Library/Application Support/Google/Chrome"
    : process.platform === "win32"
      ? "Google/Chrome/User Data"
      : "google-chrome",
);
const channel = process.env.CHROME_CHANNEL || "chrome";
const origin = "http://127.0.0.1:19239/";
const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  LOCALAPPDATA: home,
  XDG_CONFIG_HOME: home,
  SERVER_PORT: "19239",
  AUTH_MODE: "local",
  DB_DRIVER: "sqlite3",
  DB_DSN: "",
  BROWSER_OPEN: "true",
  DESKTOP_MODE: "webview",
  MOCHI_CONFIG: "",
  GUIDE_KEY: "",
  GUIDE_URL: "",
  OIDC_CLIENT_ID: "",
  OIDC_CLIENT_SECRET: "",
  OIDC_ISSUER: "",
  ACCOUNT_URL: "",
};
const file = join(userData, "Default", "Bookmarks");
const title = "Offline <Research> & 開発";
const link = "https://example.org/offline";
async function addBookmark(directory, title, link) {
  const profile = await chromium.launchPersistentContext(userData, {
    channel,
    args: [
      "--profile-directory=" + directory,
      "--disable-sync",
      "--disable-background-networking",
    ],
  });
  try {
    const p = profile.pages()[0];
    p.setDefaultTimeout(7000);
    await p.goto("chrome://bookmarks/");
    await p.getByRole("button", { name: /^(整理|Organize)$/i }).click();
    await p
      .getByRole("menuitem", { name: /^(添加新书签|Add new bookmark)$/i })
      .click();
    await p.getByRole("textbox", { name: /^(名称|Name)$/ }).fill(title);
    await p.getByRole("textbox", { name: /^(网址|URL)$/ }).fill(link);
    await p.getByRole("button", { name: /^(保存|Save)$/ }).click();
    await p.getByText(title).first().waitFor();
  } finally {
    await profile.close();
  }
}
await addBookmark("Default", title, link);
await addBookmark("Profile 2", "Other profile", "https://example.net/second");
const otherFile = join(userData, "Profile 2", "Bookmarks");
const other = await readFile(otherFile);
const original = await readFile(file);
const folder = JSON.parse(original).roots.bookmark_bar.name;
function persisted() {
  const db = new DatabaseSync(join(home, ".mochidock", "mochi.db"), {
    readOnly: true,
  });
  try {
    return db
      .prepare("SELECT body FROM resources")
      .all()
      .map((r) => JSON.parse(r.body));
  } finally {
    db.close();
  }
}

async function launch(exe, args, run) {
  const child = spawn(exe, args, { cwd: home, env, stdio: "inherit" });
  try {
    for (let n = 0; n < 160; n++) {
      if (child.exitCode !== null || child.signalCode)
        throw Error("Desktop exited");
      if (
        (await fetch(origin + "health/ready").catch(() => null))?.status === 204
      )
        return await run();
      await sleep(150);
    }
    throw Error("Desktop unavailable");
  } finally {
    if (child.exitCode === null && !child.signalCode) {
      const exit = once(child, "exit");
      child.kill("SIGINT");
      await exit;
    }
  }
}

if (process.argv[3]) {
  const browser = await chromium.launch({ channel });
  try {
    await launch(resolve(process.argv[3]), ["--no-browser"], async () => {
      const p = await browser.newPage({
        viewport: { width: 390, height: 830 },
      });
      p.setDefaultTimeout(7000);
      const btn = (name) => p.getByRole("button", { name, exact: true });
      await p.goto(origin);
      await p.getByLabel("密码", { exact: true }).fill("123456");
      await btn("登录").click();
      await btn("导入与导出").click();
      if (await p.evaluate(() => !!window.mochiBookmarks))
        throw Error("Native bridge in browser");
      const zone = p.locator(".book-file");
      await zone.drop({ files: [file, file] });
      await p.getByRole("alert").waitFor();
      await zone.drop({ files: file });
      await p.getByText(/预计新增 1 项/).waitFor();
      if (persisted().length) throw Error("Wrote data before confirmation");
      await btn("更换来源").click();
      await p.getByLabel("选择导入文件").setInputFiles(file);
      await btn("确认导入").click();
      await p.locator("article").filter({ hasText: title }).waitFor();
      await p.reload();
      await btn("导入与导出").click();
      await zone.drop({ files: file });
      await p.getByText(/预计新增 0 项/).waitFor();
      if (await btn("确认导入").isEnabled())
        throw Error("Duplicate import enabled");
      if (
        await p.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error("Mobile overflow");
    });
  } finally {
    await browser.close();
  }
} else {
  const driver = await readFile(join(dir, "testdata/bookmarks.js"), "utf8");
  const src = join(home, "driver.go"),
    overlay = join(home, "overlay.json"),
    exe = join(home, "window.exe");
  await writeFile(
    src,
    `package main
import ("html/template";"strings")
func init(){
 accountPage=template.Must(template.New("account").Parse(strings.Replace(markup,"</head>","<script src='/desktop.js'></script></head>",1)))
 nativeScript=append(nativeScript,${JSON.stringify("\n" + driver)}...)
}`,
  );
  await writeFile(
    overlay,
    JSON.stringify({ Replace: { [join(dir, "driver.go")]: src } }),
  );
  execFileSync(
    "go",
    [
      "build",
      "-trimpath",
      "-tags",
      process.platform === "linux" ? "production,gtk3" : "production",
      "-overlay",
      overlay,
      "-o",
      exe,
      ".",
    ],
    { cwd: dir, env: { ...process.env, CGO_ENABLED: "1" } },
  );
  await launch(exe, [], async () => {
    for (let n = 0; n < 160; n++) {
      await sleep(180);
      if (persisted().some((item) => item.Star)) return;
    }
    throw Error(
      "No starred bookmark after native preview, confirmation and reload",
    );
  });
}
const rows = persisted();
if (
  rows.length !== 1 ||
  rows[0].Name !== title ||
  rows[0].Links[0].URL !== link ||
  rows[0].Group !== folder ||
  !(await readFile(otherFile)).equals(other) ||
  !(await readFile(file)).equals(original)
)
  throw Error("Bookmark data or original file changed unexpectedly");
console.log(
  process.argv[3]
    ? "Offline drop, preview, duplicate detection and SQLite passed."
    : "Chrome discovery, native preview, reload and SQLite passed.",
);
