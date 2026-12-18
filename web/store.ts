import { remote, session, type Item } from "./src/api/client";
export { blank, type Item, type Link } from "./src/catalog/model";
export const demo = import.meta.env.VITE_DEMO === "true";
export const accountPage = () =>
  demo ? Promise.resolve(undefined) : session();
export const list = async () =>
  demo ? (await import("./src/catalog/demo")).list() : remote.list();
export const save = async (i: Item, remove = false) =>
  demo
    ? (await import("./src/catalog/demo")).save(i, remove)
    : remote.save(i, remove);
export const preview = remote.preview;
