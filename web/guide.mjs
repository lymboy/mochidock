// Opt-in integration journey. Use an isolated catalog and a real guide provider.
// This writes a new resource, performs a paid generation and checks persistence.
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";

const base = new URL(process.argv[2]);
if (base.hostname !== "127.0.0.1" || !base.pathname.endsWith("/")) {
  throw Error("Use an isolated local instance with a trailing slash");
}
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 850 },
    isMobile: true,
    hasTouch: true,
  });
  const headers = { "X-Mochi": "1" };
  const api = (path) => new URL("api/" + path, base).href;
  const name = "Guide " + randomUUID();
  await page.goto(base.href);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  const url = page.getByLabel("LinksURL0");
  const calls = [];
  page.on("request", (request) => {
    if (request.url() === api("guide")) calls.push(request);
  });
  const complete = page.waitForResponse(api("preview"));
  await url.fill("https://vuejs.org/");
  await url.blur();
  const metadata = await (await complete).json();
  await page.waitForFunction(
    (title) =>
      document.querySelector('input[placeholder="例如 GitLab"]').value ===
      title,
    metadata.Name,
  );
  const description = page.getByPlaceholder("用一句话记录它的用途");
  if (
    !metadata.Name ||
    !metadata.Description ||
    metadata.GuideTicket ||
    (await description.inputValue()) !== metadata.Description ||
    calls.length
  )
    throw Error("Complete metadata should be used without generation");
  const partial = page.waitForResponse(api("preview"));
  await url.fill(process.argv[3] || "https://example.org/");
  await url.blur();
  const preview = await partial;
  if (!preview.ok())
    throw Error("Partial preview unavailable: " + preview.status());
  const pageInfo = await preview.json();
  if (pageInfo.Description || !pageInfo.GuideTicket)
    throw Error(
      "Use a public test page with a missing description and an enabled guide provider",
    );
  await page
    .getByText(/AI 正在|AI 已补全|AI 根据域名生成/)
    .first()
    .waitFor();
  if (
    pageInfo.Name &&
    (await page.getByPlaceholder("例如 GitLab").inputValue()) !== pageInfo.Name
  )
    throw Error("Page title missing before manual edit");
  await page.getByPlaceholder("例如 GitLab").fill(name);
  await page.getByText(/AI 已补全空白项|AI 根据域名生成/).waitFor();
  const result = await calls[0].response();
  if (!result.ok())
    throw Error("Real guide service failed: " + result.status());
  const fields = await result.json();
  await page.getByText("保存资源").click();
  await page.locator("article").filter({ hasText: name }).waitFor();
  await page.reload();
  await page.locator("article").filter({ hasText: name }).waitFor();
  const list = await (await page.request.get(api("items"), { headers })).json();
  const saved = list.find((item) => item.Name === name);
  if (
    calls.length !== 1 ||
    !saved?.Notes ||
    saved.Notes !== fields.Notes ||
    saved.Description !== fields.Description ||
    saved.Group !== fields.Group ||
    !saved.Tags.length ||
    saved.Tags.join() !== fields.Tags.join()
  ) {
    throw Error("Generated fields or manual title did not survive reload");
  }
  const replay = await page.request.post(api("guide"), {
    headers,
    data: calls[0].postData(),
  });
  if (replay.status() !== 410)
    throw Error("Previously consumed ticket accepted");
  console.log("Generated and persisted a searchable resource", saved.ID);
} finally {
  await browser.close();
}
