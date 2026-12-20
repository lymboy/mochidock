import type { Item, Library, Space } from "../api/client";
export const empty = (): Library => ({
  Version: 0,
  Spaces: [{ ID: "default", Name: "默认空间", Archived: false, Folders: [] }],
  Items: [],
});
export const home = (i: Item) => i.Space || "default";
export const path = (i: Item) =>
  i.Group ? [...(i.Parents ?? []), i.Group] : [];
export const under = (p: string[], base: string[]) =>
  base.every((part, n) => part === p[n]);
export const same = (p: string[], base: string[]) =>
  p.length === base.length && under(p, base);
export const place = (i: Item, Space: string, p: string[]): Item => ({
  ...i,
  Space,
  Parents: p.slice(0, -1),
  Group: p.at(-1) ?? "",
});
export const label = (p: string[]) => p.join(" / ") || "根目录";
export function folders(s: Space, items: Item[]) {
  const nodes = new Map<string, string[]>();
  const add = (p: string[]) => {
    for (let n = 1; n <= p.length; n++) {
      const parent = p.slice(0, n);
      nodes.set(JSON.stringify(parent), parent);
    }
  };
  s.Folders.forEach(add);
  items.forEach((i) => {
    if (home(i) === s.ID) add(path(i));
  });
  return [...nodes.values()];
}
export function unique(paths: string[][]) {
  return [...new Map(paths.map((p) => [JSON.stringify(p), p])).values()];
}
export type Apply = (spaces: Space[], items: Item[]) => Promise<void>;
export const pick = (spaces: Space[], id: string) =>
  spaces.find((s) => s.ID === id) ?? spaces.find((s) => !s.Archived)!;
export function initial(lib: Library) {
  const start = localStorage.getItem("mochi.start");
  const prev = localStorage.getItem("mochi.last");
  const live = lib.Spaces.filter((s) => !s.Archived);
  if (live.length === 1) return live[0].ID;
  if (start === "all" || (!start && prev === "all")) return "all";
  return pick(live, start && start !== "ask" ? start : prev || "").ID;
}
