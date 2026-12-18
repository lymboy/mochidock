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
export async function list(): Promise<Item[]> {
  if (localStorage.getItem(key) === null)
    localStorage.setItem(key, JSON.stringify(samples()));
  return JSON.parse(localStorage.getItem(key)!);
}
export async function save(i: Item, remove = false) {
  const all = await list();
  const next = all.filter((x) => x.ID !== i.ID);
  if (!remove)
    next.splice(
      Math.max(
        0,
        all.findIndex((x) => x.ID === i.ID),
      ),
      0,
      { ...i, Version: i.Version + 1 },
    );
  localStorage.setItem(key, JSON.stringify(next));
}
