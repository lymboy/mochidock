import type { Library, Item, Space } from "../api/client";
import { blank } from "../catalog/model";
import { empty, home, path, pick, place, unique } from "./tree";

export type Archive = { format: "mochidock/1"; spaces: Space[]; items: Item[] };
export type Source = Archive & {
  skipped: number;
  kind: "HTML" | "JSON" | "备份" | "浏览器书签";
};
const str = (x: unknown): x is string => typeof x === "string";
const text = (x: unknown): x is string => str(x) && !!x.trim();
const validPath = (p: unknown): p is string[] =>
  Array.isArray(p) &&
  p.length <= 48 &&
  p.every((x) => text(x) && Array.from(x).length <= 512 && !x.includes("\0"));
function url(value: string) {
  if (!str(value) || !/^https?:\/\//i.test(value) || /[\\\r\n\t]/.test(value))
    return;
  try {
    const u = new URL(value);
    if (u.hostname && !u.username && !u.password) return u;
  } catch {}
}
export function sensitive(value: string) {
  const u = url(value);
  if (!u) return true;
  const h = u.hostname.toLowerCase();
  return !!(
    u.search ||
    u.hash ||
    !h.includes(".") ||
    /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) ||
    /\.(local|corp|lan|internal|intranet)$/.test(h) ||
    /\/(auth|token|invite|reset|sso)(\/|$)/i.test(u.pathname)
  );
}
function validate(i: Item) {
  return (
    i &&
    text(i.Name) &&
    str(i.Group) &&
    str(i.Notes) &&
    str(i.Description) &&
    str(i.Logo) &&
    (!i.Logo ||
      url(i.Logo) ||
      /^data:image\/(png|jpeg|webp);base64,[\da-z+/=]+$/i.test(i.Logo)) &&
    (!i.Space || text(i.Space)) &&
    (!i.Parents ||
      (validPath(i.Parents) && (!i.Parents.length || !!i.Group))) &&
    validPath(path(i)) &&
    typeof i.Star === "boolean" &&
    Array.isArray(i.Tags) &&
    i.Tags.every(str) &&
    Array.isArray(i.Links) &&
    i.Links.length &&
    i.Links.every((l) => l && text(l.Label) && url(l.URL)) &&
    Array.isArray(i.Docs) &&
    i.Docs.every(
      (d) =>
        d &&
        text(d.Label) &&
        url(d.URL) &&
        (d.Body === undefined || str(d.Body)),
    )
  );
}
// Shared by the local WebView bridge and manually chosen Chromium files.
// Only URL, title and folder hierarchy are carried into the import preview.
export function chromiumBookmarks(data: unknown): Source {
  const source: Source = {
    kind: "浏览器书签",
    format: "mochidock/1",
    spaces: empty().Spaces,
    items: [],
    skipped: 0,
  };
  const record = (x: unknown): x is Record<string, unknown> =>
    typeof x === "object" && x !== null && !Array.isArray(x);
  const invalid = () => new Error("无法识别浏览器书签，请改用导出的 HTML 文件");
  if (!record(data) || !record(data.roots)) throw invalid();
  function visit(node: unknown, parent: string[], rootLabel?: string) {
    if (!record(node)) throw invalid();
    if (node.type === "url" && !rootLabel) {
      const address = str(node.url) && url(node.url);
      if (!address) {
        source.skipped++;
        return;
      }
      source.items.push(
        place(
          {
            ...blank(),
            Name: text(node.name) ? node.name.trim() : address.hostname,
            Links: [{ Label: "默认", URL: address.href }],
          },
          "default",
          parent,
        ),
      );
      return;
    }
    if (node.type !== "folder" || !Array.isArray(node.children))
      throw invalid();
    if (rootLabel && !node.children.length) return;
    const name = text(node.name)
      ? node.name.trim()
      : rootLabel || "未命名文件夹";
    const next = [...parent, name];
    if (!validPath(next)) throw Error("文件夹名称太长或深度超过 48 层");
    source.spaces[0].Folders.push(next);
    for (const child of node.children) visit(child, next);
  }
  for (const [key, label] of Object.entries({
    bookmark_bar: "书签栏",
    other: "其他书签",
    synced: "移动设备书签",
  })) {
    if (Object.hasOwn(data.roots, key)) visit(data.roots[key], [], label);
  }
  if (!source.items.length) throw Error("这份资料中没有可导入的 HTTP(S) 书签");
  return source;
}

export function parse(raw: string): Source {
  if (new Blob([raw]).size > 32 * 1024 * 1024)
    throw Error("文件超过 32 MiB，请分批导入");
  const source: Source = {
    kind: "HTML",
    format: "mochidock/1",
    spaces: empty().Spaces,
    items: [],
    skipped: 0,
  };
  if (!raw.trimStart().startsWith("<")) {
    let data;
    try {
      data = JSON.parse(raw.replace(/^\uFEFF/, ""));
    } catch {
      throw Error("请选择书签 HTML、浏览器 Bookmarks 文件或麻薯屋 JSON");
    }
    if (Array.isArray(data)) {
      source.kind = "JSON";
      source.items = data;
    } else if (data?.roots) {
      return chromiumBookmarks(data);
    } else if (data?.format === "mochidock/1") {
      source.kind = "备份";
      source.spaces = data.spaces;
      source.items = data.items;
    } else throw Error("无法识别备份版本");
    const ids = new Set<string>(),
      names = new Set<string>();
    if (
      !Array.isArray(source.spaces) ||
      !source.spaces.length ||
      source.spaces.some((s) => {
        if (
          !s ||
          !text(s.ID) ||
          !text(s.Name) ||
          Array.from(s.Name).length > 120 ||
          ids.has(s.ID) ||
          names.has(s.Name.trim().toLowerCase()) ||
          typeof s.Archived !== "boolean" ||
          !Array.isArray(s.Folders) ||
          !s.Folders.every((p) => validPath(p) && p.length)
        )
          return true;
        ids.add(s.ID);
        names.add(s.Name.trim().toLowerCase());
        return false;
      })
    )
      throw Error("空间或文件夹信息无效");
    if (
      !Array.isArray(source.items) ||
      source.items.some((i) => !validate(i) || !ids.has(home(i)))
    )
      throw Error("备份中存在不完整的资源或不支持的地址，未写入任何数据");
    return source;
  }
  // Detached template: no embedded scripts, images or page links are executed.
  const template = document.createElement("template");
  template.innerHTML = raw;
  const root = template.content.querySelector("dl");
  if (!root) throw Error("没有找到浏览器书签目录，请使用浏览器导出的 HTML");
  const stack: string[][] = [];
  let pending = "";
  // Netscape bookmark HTML permits omitted end tags. Follow DL nesting, not DT parents.
  function visit(el: Element) {
    const tag = el.localName;
    if (tag === "h3") {
      pending = el.textContent?.trim() || "未命名文件夹";
      return;
    }
    if (tag === "a") {
      const address = url(el.getAttribute("href") ?? "");
      if (!address) {
        source.skipped++;
        return;
      }
      const p = stack.at(-1) ?? [];
      source.items.push(
        place(
          {
            ...blank(),
            Name: el.textContent?.trim() || address.hostname,
            Links: [{ Label: "默认", URL: address.href }],
          },
          "default",
          p,
        ),
      );
      return;
    }
    if (tag === "dl") {
      const parent = stack.at(-1) ?? [];
      const next = pending ? [...parent, pending] : parent;
      if (!validPath(next)) throw Error("文件夹名称太长或深度超过 48 层");
      if (pending) source.spaces[0].Folders.push(next);
      pending = "";
      stack.push(next);
    }
    for (const child of el.children) visit(child);
    if (tag === "dl") {
      stack.pop();
      pending = "";
    }
  }
  visit(root);
  if (!source.items.length && !source.spaces[0].Folders.length)
    throw Error("没有可导入的 HTTP(S) 书签");
  return source;
}

export function prepare(
  lib: Library,
  source: Source,
  target: string,
  base: string[],
  restore: boolean,
  copies: boolean,
) {
  let spaces = lib.Spaces.map((s) => ({ ...s }));
  const map = new Map<string, string>();
  const pristine = lib.Version === 0 && !lib.Items.length;
  if (
    restore &&
    pristine &&
    source.spaces.some((s) => s.ID === "default") &&
    source.spaces.some((s) => !s.Archived)
  ) {
    spaces = [];
  }
  for (const src of source.spaces) {
    let dest = pick(spaces, target);
    if (restore) {
      const existing = spaces.find(
        (s) => s.Name.toLowerCase() === src.Name.toLowerCase(),
      );
      if (existing) dest = existing;
      else {
        const id =
          src.ID === "default" && !spaces.some((s) => s.ID === "default")
            ? "default"
            : crypto.randomUUID();
        dest = { ID: id, Name: src.Name, Archived: src.Archived, Folders: [] };
        spaces.push(dest);
      }
    }
    map.set(src.ID, dest.ID);
    dest.Folders = unique([
      ...dest.Folders,
      ...src.Folders.map((p) => [...base, ...p]),
    ]);
  }
  // Compare in the destination folder, retaining a URL intentionally filed elsewhere.
  const key = (i: Item) =>
    JSON.stringify([home(i), path(i), i.Links.map((l) => new URL(l.URL).href)]);
  const seen = new Set(lib.Items.map(key));
  const items: Item[] = [];
  let duplicates = 0;
  for (const i of source.items) {
    const dest = map.get(home(i))!;
    const next = place({ ...i, ID: crypto.randomUUID(), Version: 0 }, dest, [
      ...base,
      ...path(i),
    ]);
    const k = key(next);
    if (seen.has(k)) {
      duplicates++;
      if (!copies) continue;
    }
    seen.add(k);
    items.push(next);
  }
  return {
    spaces,
    items,
    duplicates,
    first: items[0] ? home(items[0]) : (map.values().next().value ?? target),
  };
}

const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replace(/[\r\n]+/g, " ");
type Node = { folders: Map<string, Node>; links: string[] };
export function bookmarks(
  spaces: Space[],
  items: Item[],
  allLinks: boolean,
  includeSensitive: boolean,
) {
  const root: Node = { folders: new Map(), links: [] };
  function get(p: string[]) {
    let node = root;
    for (const name of p) {
      if (!node.folders.has(name))
        node.folders.set(name, { folders: new Map(), links: [] });
      node = node.folders.get(name)!;
    }
    return node;
  }
  let flagged = 0,
    count = 0;
  const prefix = (id: string) =>
    spaces.length > 1 ? [pick(spaces, id).Name] : [];
  for (const s of spaces)
    for (const p of s.Folders) get([...prefix(s.ID), ...p]);
  for (const i of items) {
    const links = allLinks ? i.Links : i.Links.slice(0, 1);
    for (const l of links) {
      if (!url(l.URL)) continue;
      if (sensitive(l.URL)) {
        flagged++;
        if (!includeSensitive) continue;
      }
      const name = links.length > 1 ? i.Name + " · " + l.Label : i.Name;
      get([...prefix(home(i)), ...path(i)]).links.push(
        '<DT><A HREF="' + escape(l.URL) + '">' + escape(name) + "</A>",
      );
      count++;
    }
  }
  const lines = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
  ];
  function write(node: Node) {
    lines.push("<DL><p>");
    for (const [name, sub] of node.folders) {
      lines.push("<DT><H3>" + escape(name) + "</H3>");
      write(sub);
    }
    for (const link of node.links) lines.push(link);
    lines.push("</DL><p>");
  }
  write(root);
  return { data: lines.join("\n"), flagged, count };
}
export function download(format: "json" | "html", data: string) {
  if (
    !window.dispatchEvent(
      new CustomEvent("mochi:export", {
        cancelable: true,
        detail: { format, data },
      }),
    )
  )
    return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], {
      type: format === "html" ? "text/html;charset=utf-8" : "application/json",
    }),
  );
  a.download = "mochidock." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
