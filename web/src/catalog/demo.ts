import { seeds } from "./brands";
import { blank, type Item } from "./model";
const key = "mochi-demo-v1";
const samples = () =>
  seeds.map(([i, d, Group, Description, ...Tags], n) => ({
    ...blank(),
    Name: i.title,
    Group,
    Description,
    Tags,
    Star: n < 3,
    Links: [{ Label: "官网", URL: "https://" + d }],
    Version: 1,
  }));
import type { Library } from "../api/client";
import { empty } from "../library/tree";
const v2 = "mochi-demo-v2";
export async function library(): Promise<Library> {
  const raw = localStorage.getItem(v2);
  if (raw) return JSON.parse(raw);
  const old = localStorage.getItem(key);
  const data = { ...empty(), Items: old ? JSON.parse(old) : samples() };
  localStorage.setItem(v2, JSON.stringify(data));
  return data;
}
export async function apply(changes: Library, remove = false) {
  const data = await library();
  const map = new Map(data.Items.map((i) => [i.ID, i]));
  const added: Item[] = [];
  if (data.Version !== changes.Version) throw Error("内容有更新，请刷新后重试");
  for (const i of changes.Items) {
    if ((map.get(i.ID)?.Version ?? 0) !== i.Version)
      throw Error("内容有更新，请刷新后重试");
    if (remove) map.delete(i.ID);
    else if (i.Version) map.set(i.ID, { ...i, Version: i.Version + 1 });
    else added.push({ ...i, Version: 1 });
  }
  const next = {
    Spaces: changes.Spaces,
    Version: data.Version + 1,
    Items: [...added, ...map.values()],
  };
  localStorage.setItem(v2, JSON.stringify(next));
  return next.Version;
}
export async function save(item: Item, remove = false) {
  return apply({ ...(await library()), Items: [item] }, remove);
}
