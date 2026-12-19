// Build a separate, non-distributable executable with a DOM driver. No test
// credentials, switches or automation hooks are compiled into release builds.
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";

const dir = import.meta.dirname;
const tmp = await mkdtemp(resolve(process.argv[2], "window-"));
const exe = join(tmp, "journey.exe");
const source = join(tmp, "driver.go");
const overlay = join(tmp, "overlay.json");
const driver = await readFile(join(dir, "testdata/window.js"), "utf8");
await writeFile(
  source,
  `package main
import ("html/template"; "strings")
func init() {
    accountPage = template.Must(template.New("account").Parse(
        strings.Replace(markup, "</head>", \`<script src="/desktop.js"></script></head>\`, 1)))
    nativeScript = append(nativeScript, ${JSON.stringify("\n" + driver)}...)
}`,
);
await writeFile(
  overlay,
  JSON.stringify({ Replace: { [join(dir, "driver.go")]: source } }),
);
const tags = process.platform === "linux" ? "production,gtk3" : "production";
execFileSync(
  "go",
  ["build", "-trimpath", "-tags", tags, "-overlay", overlay, "-o", exe, "."],
  {
    cwd: dir,
    stdio: "inherit",
    env: { ...process.env, CGO_ENABLED: "1" },
  },
);
const child = spawn(exe, ["--config", join(tmp, "application.properties")], {
  cwd: tmp,
  stdio: "inherit",
  env: {
    ...process.env,
    SERVER_PORT: "19238",
    AUTH_MODE: "local",
    DB_DRIVER: "sqlite3",
    DB_DSN: "",
    BROWSER_OPEN: "true",
    DESKTOP_MODE: "webview",
    GUIDE_KEY: "",
    GUIDE_URL: "",
    OIDC_ISSUER: "",
    OIDC_CLIENT_ID: "",
    OIDC_CLIENT_SECRET: "",
    ACCOUNT_URL: "",
  },
});
try {
  let passed = false;
  for (let i = 0; i < 180; i++) {
    await sleep(250);
    if (child.exitCode !== null || child.signalCode)
      throw Error("Window exited early");
    const ready = await fetch("http://127.0.0.1:19238/health/ready").catch(
      () => null,
    );
    if (ready?.status !== 204) continue;
    const db = new DatabaseSync(join(tmp, "mochi.db"), { readOnly: true });
    const rows = db.prepare("SELECT body FROM resources").all();
    db.close();
    if (rows.length !== 1) continue;
    const item = JSON.parse(rows[0].body);
    if (
      item.Name === "Native journey" &&
      item.Star &&
      item.Links[0].URL === "https://example.org"
    ) {
      passed = true;
      break;
    }
  }
  if (!passed) throw Error("No starred resource after native login and reload");
  console.log(
    "System WebView login, save, reload and star persisted in SQLite.",
  );
} finally {
  if (child.exitCode === null && !child.signalCode) {
    const exit = once(child, "exit");
    child.kill("SIGINT");
    await exit;
  }
}
