import type { components } from "./schema";

type Schemas = components["schemas"];
export type Library = Schemas["Library"];
export type Space = Schemas["Workspace"];
export type Scope = {
  space: string;
  folder: string[];
  direct: boolean;
  archived: boolean;
};
export type Item = Schemas["Item"];
export type Link = Schemas["Link"];
export type Session = Schemas["Session"];
export type Results = Schemas["SearchResults"];

let account: string | undefined;

async function request<T>(
  path: string,
  method = "GET",
  body?: string,
  signal?: AbortSignal,
  withGuide = false,
): Promise<T> {
  const response = await fetch(new URL("./api/" + path, window.location.href), {
    method,
    body,
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(22000),
    headers: {
      "X-Mochi": "1",
      ...(withGuide ? { "X-Guide": "1" } : {}),
      ...(method === "PUT" || path === "search"
        ? { "Content-Type": "application/json" }
        : {}),
    },
  });
  if (response.status === 401 && account) {
    location.replace(account);
    throw Error("登录已过期，请重新登录");
  }
  if (!response.ok) {
    if (response.status === 413) throw Error("文件超过服务器限制，请分批导入");
    if (response.status === 400) throw Error("请检查资源地址、目录和文件格式");
    if (response.status === 409) throw Error("内容有更新，请刷新后重试");
    if (response.status === 429) throw Error("请求较多，请稍后再试");
    if (response.status === 503) throw Error("服务暂时不可用，请稍后重试");
    if (path === "preview")
      throw Error("未能解析，请手动填写。内网地址仅支持手动添加");
    throw Error("操作失败，请检查服务或输入内容");
  }
  return response.json();
}
export async function session() {
  const config = await request<Session>("session");
  if (config.mode === "external") {
    if (!config.account) throw Error("账号服务未配置");
    const url = new URL(config.account, location.origin);
    if (url.origin !== location.origin) throw Error("账号服务地址无效");
    account = url.href;
  }
  return account;
}
export const remote = {
  library: () => request<Library>("library"),
  apply: (data: Library) =>
    request<number>("library", "PUT", JSON.stringify(data)),
  search: (query: string, signal: AbortSignal, scope: Scope) =>
    request<Results>(
      "search",
      "POST",
      JSON.stringify({ query, ...scope }),
      signal,
    ),
  list: () => request<Item[]>("items"),
  save: (i: Item, remove = false) =>
    remove
      ? request<boolean>(
          "items/" + encodeURIComponent(i.ID) + "/" + i.Version,
          "DELETE",
        )
      : request<Item>("items", "PUT", JSON.stringify(i)),
  preview: (url: string, signal: AbortSignal, withGuide = false) =>
    request<Schemas["Preview"]>("preview", "POST", url, signal, withGuide),
  guide: (ticket: string, signal: AbortSignal) =>
    request<Schemas["Guide"]>("guide", "POST", ticket, signal),
};
