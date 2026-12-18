import type { Item } from "../api/client";
export type { Item, Link } from "../api/client";
export const blank = (): Item => ({
  ID: crypto.randomUUID(),
  Name: "",
  Description: "",
  Group: "",
  Tags: [],
  Logo: "",
  Links: [{ Label: "默认", URL: "" }],
  Docs: [],
  Notes: "",
  Star: false,
  Version: 0,
});
