// Exercise a real packaged binary, browser and SQLite database in a fresh profile.
import { chromium } from "../web/node_modules/playwright/index.mjs";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";

const exe = resolve(process.argv[2]);
const profile = await mkdtemp(resolve(process.argv[3], "Mochi 测试 "));
const dir = join(profile, ".mochidock");
const url = "http://127.0.0.1:19237/";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
const page = await browser.newPage();
page.setDefaultTimeout(9000);
let service;
async function start() {
  service = spawn(exe, ["--no-browser"], {
    stdio: "inherit",
    cwd: profile,
    env: {
      ...process.env,
      HOME: profile,
      USERPROFILE: profile,
      MOCHI_CONFIG: "",
      SERVER_PORT: "19237",
      AUTH_MODE: "local",
      DB_DRIVER: "sqlite3",
      DB_DSN: "",
      GUIDE_KEY: "",
      GUIDE_URL: "",
      OIDC_CLIENT_ID: "",
      OIDC_CLIENT_SECRET: "",
      OIDC_ISSUER: "",
      ACCOUNT_URL: "",
    },
  });
  for (let i = 0; i < 120; i++) {
    if (service.exitCode !== null)
      throw Error("Application exited during startup");
    if ((await fetch(url + "health/ready").catch(() => null))?.status === 204)
      return;
    await sleep(100);
  }
  throw Error("Application did not become ready");
}
async function stop() {
  if (!service || service.exitCode !== null || service.signalCode) return;
  const exit = once(service, "exit");
  service.kill("SIGINT");
  await exit;
}
async function access() {
  return (
    await page.request.get(url + "api/items", { headers: { "X-Mochi": "1" } })
  ).status();
}
const button = (name) => page.getByRole("button", { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });
async function login(password) {
  await field("密码").fill(password);
  await button("登录").click();
}
try {
  await start();
  const config = await readFile(join(dir, "application.properties"), "utf8");
  await page.goto(url);
  if ((await access()) !== 401) throw Error("Expected private collection");
  await login("incorrect");
  await page.getByRole("status").waitFor();
  await login("123456");
  await button("添加资源").click();
  const name = "Mochi-" + randomUUID().slice(0, 8);
  await field("LinksURL0").fill("https://example.org");
  await page.getByPlaceholder("例如 GitLab").fill(name);
  await page.locator("textarea").fill("Windows 本地收藏");
  await button("保存资源").click();
  await page.locator("article").filter({ hasText: name }).waitFor();
  await page.getByRole("link", { name: "账号与退出" }).first().click();
  const next = randomUUID();
  await field("当前密码").fill("123456");
  await field("新密码").fill(next);
  await field("确认新密码").fill(next);
  await button("修改密码").click();
  await page.getByText(/密码已更新/).waitFor();
  if ((await access()) !== 401)
    throw Error("Previous session still authorized");
  await stop();
  const db = new DatabaseSync(join(dir, "mochi.db"), { readOnly: true });
  const rows = db.prepare("SELECT body FROM resources").all();
  const record = JSON.parse(rows[0].body);
  if (
    rows.length !== 1 ||
    record.Name !== name ||
    record.Notes !== "Windows 本地收藏"
  )
    throw Error("SQLite persistence failed");
  db.close();
  await start();
  if (config !== (await readFile(join(dir, "application.properties"), "utf8")))
    throw Error("Profile changed");
  await page.goto(url);
  await login("123456");
  await page.getByRole("status").waitFor();
  await login(next);
  await page.locator("article").filter({ hasText: name }).waitFor();
  await page.getByRole("link", { name: "账号与退出" }).first().click();
  await button("退出登录").click();
  await button("登录").waitFor();
  if ((await access()) !== 401) throw Error("Logout failed");
  console.log(
    "First run, login, resource persistence, password change, restart and logout passed.",
  );
} finally {
  await stop();
  await browser.close();
}
