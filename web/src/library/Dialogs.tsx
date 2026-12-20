import { useState } from "react";
import {
  Archive,
  ArchiveRestore,
  Check,
  Layers,
  FolderOpen,
  PenLine,
  Plus,
} from "lucide-react";
import type { Library, Space, Item } from "../api/client";
import { Panel } from "../search/Panel";
import {
  type Apply,
  home,
  folders,
  under,
  same,
  path,
  place,
  pick,
  label,
} from "./tree";

export function useTask() {
  const [pending, busy] = useState(false),
    [message, say] = useState("");
  async function run(fn: () => Promise<void>) {
    if (pending) return;
    busy(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return { pending, message, run, say };
}
type Common = { lib: Library; apply: Apply; close: () => void };
export function Spaces({
  lib,
  active,
  apply,
  close,
  select,
}: Common & { active: string; select: (id: string) => void }) {
  const [editing, setEdit] = useState<Space>(),
    [name, setName] = useState(""),
    [confirm, setConfirm] = useState<Space>();
  const { pending, message, run, say } = useTask();
  const live = lib.Spaces.filter((s) => !s.Archived);
  const count = (id: string) => lib.Items.filter((i) => home(i) === id).length;
  const [start, choose] = useState(localStorage.getItem("mochi.start") || "");
  function toggle(s: Space) {
    run(async () => {
      const spaces = lib.Spaces.map((x) =>
        x.ID === s.ID ? { ...s, Archived: !s.Archived } : x,
      );
      await apply(spaces, []);
      if (s.ID === start) {
        localStorage.removeItem("mochi.start");
        choose("");
      }
      if (active === s.ID && !s.Archived)
        select(spaces.find((x) => !x.Archived)!.ID);
      else if (s.Archived) select(s.ID);
      setConfirm(undefined);
    });
  }
  return (
    <Panel title="工作空间" close={close}>
      <div className="shelf">
        <button className="shelf-link" onClick={() => select("all")}>
          <Layers />
          全部空间{" "}
          <small>
            {lib.Items.filter((i) => live.some((s) => s.ID === home(i))).length}
          </small>
          {active === "all" && <Check />}
        </button>
        {lib.Spaces.slice()
          .sort((a, b) => Number(a.Archived) - Number(b.Archived))
          .map((s) => (
            <div className="line" key={s.ID}>
              <button className="shelf-link" onClick={() => select(s.ID)}>
                {s.Archived ? <Archive /> : <FolderOpen />}
                {s.Name}{" "}
                <small>
                  {s.Archived ? "已归档 · " : ""}
                  {count(s.ID)}
                </small>
                {s.ID === active && <Check />}
              </button>
              <button
                title={"重命名 " + s.Name}
                onClick={() => {
                  setEdit(s);
                  setName(s.Name);
                  setConfirm(undefined);
                }}
              >
                <PenLine />
              </button>
              <button
                disabled={pending || (!s.Archived && live.length === 1)}
                title={
                  s.Archived
                    ? "恢复 " + s.Name
                    : live.length === 1
                      ? "至少保留一个可用空间"
                      : "归档 " + s.Name
                }
                onClick={() => (s.Archived ? toggle(s) : setConfirm(s))}
              >
                {s.Archived ? <ArchiveRestore /> : <Archive />}
              </button>
            </div>
          ))}
        {confirm && (
          <div className="notice">
            归档「{confirm.Name}」后，{count(confirm.ID)}{" "}
            项资源和关联文档将从首页与搜索隐藏，可随时恢复。
            <div className="row">
              <button onClick={() => setConfirm(undefined)}>取消</button>
              <button
                className="primary"
                disabled={pending}
                onClick={() => toggle(confirm)}
              >
                确认归档
              </button>
            </div>
          </div>
        )}
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const value = name.trim();
            if (
              !value ||
              lib.Spaces.some(
                (s) =>
                  s.ID !== editing?.ID &&
                  s.Name.toLowerCase() === value.toLowerCase(),
              )
            )
              return say("请输入不重复的空间名");
            run(async () => {
              const space = editing
                ? { ...editing, Name: value }
                : {
                    ID: crypto.randomUUID(),
                    Name: value,
                    Archived: false,
                    Folders: [],
                  };
              await apply(
                editing
                  ? lib.Spaces.map((s) => (s.ID === space.ID ? space : s))
                  : [...lib.Spaces, space],
                [],
              );
              if (!editing) select(space.ID);
              setEdit(undefined);
              setName("");
            });
          }}
        >
          <input
            required
            maxLength={120}
            aria-label="空间名称"
            placeholder={editing ? "修改空间名称" : "新空间名称"}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEdit(undefined);
                setName("");
              }}
            >
              取消
            </button>
          )}
          <button disabled={pending} className="primary">
            {editing ? (
              "保存名称"
            ) : (
              <>
                <Plus />
                新建空间
              </>
            )}
          </button>
        </form>
        {message && <span role="alert">{message}</span>}
        <label>
          启动时打开
          <select
            aria-label="启动时打开"
            value={start}
            onChange={(e) => {
              choose(e.target.value);
              localStorage.setItem("mochi.start", e.target.value);
            }}
          >
            <option value="">上次使用的空间</option>
            <option value="ask">先选择空间</option>
            <option value="all">全部空间</option>
            {live.map((s) => (
              <option key={s.ID} value={s.ID}>
                {s.Name}
              </option>
            ))}
          </select>
        </label>
        <small>只有一个可用空间时直接进入。启动偏好保存在当前浏览器。</small>
      </div>
    </Panel>
  );
}

export function Destination({
  lib,
  id,
  folder,
  change,
  all = false,
}: {
  lib: Library;
  id: string;
  folder: string[];
  change: (id: string, p: string[]) => void;
  all?: boolean;
}) {
  const paths = folders(pick(lib.Spaces, id), lib.Items);
  return (
    <div className="row destination-select">
      <label>
        目标空间
        <select
          aria-label="目标空间"
          value={id}
          onChange={(e) => change(e.target.value, [])}
        >
          {lib.Spaces.filter((s) => all || !s.Archived).map((s) => (
            <option key={s.ID} value={s.ID}>
              {s.Name}
            </option>
          ))}
        </select>
      </label>
      <label>
        目标文件夹
        <select
          aria-label="目标文件夹"
          value={JSON.stringify(folder)}
          onChange={(e) => change(id, JSON.parse(e.target.value))}
        >
          {[[], ...paths].map((p) => (
            <option key={JSON.stringify(p)} value={JSON.stringify(p)}>
              {label(p)}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function Organize({
  lib,
  space,
  base,
  mode,
  items,
  apply,
  close,
  go,
}: Common & {
  space: Space;
  base: string[];
  mode: "new" | "rename" | "move";
  items: Item[];
  go: (id: string, p: string[]) => void;
}) {
  const [name, rename] = useState(mode === "rename" ? (base.at(-1) ?? "") : "");
  const [target, set] = useState({
    id: space.ID,
    p: mode === "rename" ? base.slice(0, -1) : ([] as string[]),
  });
  const { pending, message, run, say } = useTask();
  const edit = mode === "rename";
  const [deleting, confirmRemoval] = useState(false);
  const moving = mode === "move";
  const nested = lib.Items.filter(
    (i) => home(i) === space.ID && under(path(i), base),
  );
  function submit() {
    const clean = name.trim();
    const dest = moving ? target.p : [...(edit ? target.p : base), clean];
    if (
      !moving &&
      (!clean || folders(space, lib.Items).some((x) => same(x, dest)))
    )
      return say("请输入不重复的文件夹名");
    if (edit && under(dest, base)) return say("不能移动到自身或子目录");
    const convert = (p: string[]) => [...dest, ...p.slice(base.length)];
    const spaces = moving
      ? lib.Spaces
      : lib.Spaces.map((s) =>
          s.ID !== space.ID
            ? s
            : {
                ...s,
                Folders: edit
                  ? folders(s, lib.Items).map((p) =>
                      under(p, base) ? convert(p) : p,
                    )
                  : [...s.Folders, dest],
              },
        );
    const changed = moving
      ? items.map((i) => place(i, target.id, dest))
      : edit
        ? nested.map((i) => place(i, space.ID, convert(path(i))))
        : [];
    run(async () => {
      await apply(spaces, changed);
      go(moving ? target.id : space.ID, dest);
    });
  }
  return (
    <Panel
      title={
        moving
          ? "移动 " + items.length + " 项资源"
          : edit
            ? "整理文件夹"
            : "新建文件夹"
      }
      close={close}
    >
      <form
        className="shelf"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {!moving && (
          <>
            <small>
              {space.Name} / {label(base)}
            </small>
            <input
              autoFocus
              maxLength={160}
              required
              aria-label="文件夹名称"
              value={name}
              placeholder="文件夹名称"
              onChange={(e) => rename(e.target.value)}
            />
          </>
        )}
        {moving && (
          <Destination
            lib={lib}
            id={target.id}
            folder={target.p}
            change={(id, p) => set({ id, p })}
          />
        )}
        {edit && (
          <label>
            上级目录
            <select
              value={JSON.stringify(target.p)}
              onChange={(e) =>
                set({ id: space.ID, p: JSON.parse(e.target.value) })
              }
            >
              {[[], ...folders(space, lib.Items)]
                .filter((p) => !under(p, base))
                .map((p) => (
                  <option key={JSON.stringify(p)} value={JSON.stringify(p)}>
                    {label(p)}
                  </option>
                ))}
            </select>
          </label>
        )}
        {message && <span role="alert">{message}</span>}
        {edit &&
          !nested.length &&
          !space.Folders.some(
            (p) => p.length > base.length && under(p, base),
          ) && (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (!deleting) return confirmRemoval(true);
                run(async () => {
                  await apply(
                    lib.Spaces.map((s) =>
                      s.ID === space.ID
                        ? {
                            ...s,
                            Folders: folders(s, lib.Items).filter(
                              (p) => !same(p, base),
                            ),
                          }
                        : s,
                    ),
                    [],
                  );
                  go(space.ID, base.slice(0, -1));
                });
              }}
            >
              {deleting ? "确认移除空文件夹" : "移除空文件夹"}
            </button>
          )}
        <button className="primary" disabled={pending}>
          {moving ? "确认移动" : edit ? "保存文件夹" : "创建文件夹"}
        </button>
      </form>
    </Panel>
  );
}
