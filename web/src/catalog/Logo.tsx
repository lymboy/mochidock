import { useState } from "react";
import type { Item } from "./model";
import { icon } from "./brands";
export function Logo({ item: i }: { item: Item }) {
  const brand = icon(i.Links[0].URL);
  const [broken, set] = useState("");
  return (
    <span className="logo">
      {i.Logo && broken !== i.Logo ? (
        <img src={i.Logo} onError={() => set(i.Logo)} alt="" />
      ) : brand ? (
        <svg viewBox="0 0 24 24" fill={"#" + brand.hex}>
          <path d={brand.path} />
        </svg>
      ) : (
        i.Name.slice(0, 1)
      )}
    </span>
  );
}
