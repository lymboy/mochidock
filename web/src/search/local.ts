import type { Item, Results } from "../api/client";

export type Action = Results["actions"][number]["id"];
export type Hit = Results["matches"][number];
type Field = {
  label: string;
  raw: string;
  text: string;
  weight: number;
  document?: number;
};

export const fold = (text: string) =>
  text
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .toLowerCase();

const field = (
  label: string,
  raw: string,
  weight: number,
  document?: number,
): Field => ({ label, raw, text: fold(raw), weight, document });

const actions: [Action, string, string][] = [
  ["settings", "用户设置", "/settings 个人偏好 账号设置 外观 主题 布局"],
  ["create", "添加资源", "/new 新建 新增 服务 书签 文档"],
  ["favorites", "我的收藏", "/favorites 星标 收藏夹"],
  ["theme", "切换主题", "/theme 深色 浅色 暗色 夜间模式"],
  ["grid", "方块视图", "/grid 卡片 布局"],
  ["tiles", "平铺视图", "/tiles 布局"],
  ["list", "列表视图", "/list 布局"],
  [
    "export",
    "导入与导出",
    "/export /import 备份 数据 下载 JSON HTML 书签 导出 JSON",
  ],
  ["account", "账号与退出", "/account 注销 登录"],
];

// Normalize once per collection change. Images are deliberately not indexed.
export const index = (items: Item[]) =>
  items.map((i) => ({
    item: i,
    fields: [
      field("名称", i.Name, 10),
      ...i.Docs.flatMap((d, n) => [
        field("文档标题", d.Label, 9, n),
        field("文档正文", d.Body ?? "", 6, n),
        field("文档网址", d.URL, 2, n),
      ]),
      field("分组", [...(i.Parents ?? []), i.Group].join(" / "), 7),
      ...i.Tags.map((t) => field("标签", t, 8)),
      field("描述", i.Description, 5),
      field("笔记", i.Notes, 6),
      ...i.Links.flatMap((l) => [
        field("环境", l.Label, 7),
        field("网址", l.URL, 2),
      ]),
    ].filter((f) => f.raw),
  }));

function locate(text: string, term: string) {
  const pos = text.indexOf(term);
  if (pos >= 0) return { score: text === term ? 60 : pos === 0 ? 45 : 30, pos };
  if (term.length < 2) return;
  for (
    let start = text.indexOf(term[0]);
    start >= 0;
    start = text.indexOf(term[0], start + 1)
  ) {
    let gap = 0,
      n = 0;
    for (let j = start; j < text.length && gap <= 3; j++) {
      if (text[j] === term[n]) {
        if (++n === term.length) return { score: 10 - gap, pos: start };
      } else gap++;
    }
  }
}

function rank(fields: Field[], terms: string[]) {
  let score = 0,
    top = 0,
    offset = 0,
    best = fields[0];
  for (const term of terms) {
    let max = 0;
    let winner = fields[0],
      position = 0;
    for (const f of fields) {
      const match = locate(f.text, term);
      if (!match) continue;
      const points = match.score + f.weight;
      if (points > max) {
        max = points;
        winner = f;
        position = match.pos;
      }
    }
    if (!max) return;
    score += max;
    if (winner.document !== undefined) max += 100;
    if (max > top) {
      top = max;
      best = winner;
      offset = position;
    }
  }
  const start = Math.max(offset - 18, 0);
  const snippet =
    (start ? "…" : "") +
    best.raw.slice(start, start + 84) +
    (best.raw.length > start + 84 ? "…" : "");
  return { score, field: best.label, snippet, document: best.document };
}

export function find(
  entries: ReturnType<typeof index>,
  q: string,
  external: boolean,
): Results {
  const terms = fold(q).trim().split(/\s+/);
  if (!terms[0] || terms.length > 12)
    return { actions: [], matches: [], total: 0 };
  const matches = entries
    .flatMap(({ item, fields }) => {
      const result = rank(fields, terms);
      return result
        ? [{ id: item.ID, version: item.Version, title: item.Name, ...result }]
        : [];
    })
    .sort((a, b) => b.score - a.score);
  return {
    matches,
    total: matches.length,
    actions: actions.flatMap(([id, title, aliases]) =>
      (id !== "account" || external) &&
      rank([field("", title, 10), field("", aliases, 1)], terms)
        ? [{ id, title }]
        : [],
    ),
  };
}
