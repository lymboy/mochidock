import { Folder, FolderPlus, PenLine } from "lucide-react";
import { useMemo, useState, type DragEvent } from "react";
import type { Item } from "../api/client";
import { path, under } from "./tree";
export const dragType = "application/x-mochidock-id";
type Props = {
  root: string;
  base: string[];
  branches: string[][];
  pool: Item[];
  search: boolean;
  deep: boolean;
  go: (p: string[]) => void;
  organize: (mode: "new" | "rename") => void;
  toggle: (value: boolean) => void;
  move: (i: Item, p: string[]) => Promise<void>;
};
export function Directory({
  root,
  base,
  branches,
  pool,
  search,
  deep,
  go,
  organize,
  toggle,
  move,
}: Props) {
  const [over, set] = useState(""),
    [error, say] = useState("");
  const counts = useMemo(() => {
    const total = new Map<string, number>();
    for (const i of pool) {
      const p = path(i);
      if (under(p, base) && p.length > base.length) {
        const name = p[base.length];
        total.set(name, (total.get(name) ?? 0) + 1);
      }
    }
    return total;
  }, [pool, base]);
  function drop(p: string[]) {
    const id = JSON.stringify(p);
    return {
      "data-over": id === over,
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes(dragType)) return;
        e.preventDefault();
        set(id);
      },
      onDragLeave: () => set(""),
      onDrop: (e: DragEvent) => {
        e.preventDefault();
        set("");
        say("");
        const item = pool.find(
          (i) => i.ID === e.dataTransfer.getData(dragType),
        );
        if (item) move(item, p).catch((err) => say(err.message));
      },
    };
  }
  return (
    <div className="browser">
      <div className="line">
        <div className="crumbs">
          <button {...drop([])} onClick={() => go([])}>
            {root}
          </button>
          {base.map((part, n) => {
            const p = base.slice(0, n + 1);
            return (
              <span key={n}>
                {" "}
                /{" "}
                <button {...drop(p)} onClick={() => go(p)}>
                  {part}
                </button>
              </span>
            );
          })}
        </div>
        <div className="row">
          {base.length > 0 && (
            <button title="整理文件夹" onClick={() => organize("rename")}>
              <PenLine />
            </button>
          )}
          <button onClick={() => organize("new")}>
            <FolderPlus />
            新建文件夹
          </button>
        </div>
      </div>
      {!search && (
        <div className="branches">
          {branches.map((p) => (
            <button key={JSON.stringify(p)} {...drop(p)} onClick={() => go(p)}>
              <Folder />
              <span>{p.at(-1)}</span>
              <small>{counts.get(p.at(-1)!) ?? 0}</small>
            </button>
          ))}
        </div>
      )}
      <label>
        <input
          type="checkbox"
          checked={deep || search}
          disabled={search}
          onChange={(e) => toggle(e.target.checked)}
        />{" "}
        包含子目录
      </label>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
