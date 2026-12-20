import { useMemo, useState } from "react";
import { Download, Upload, FileUp } from "lucide-react";
import { Panel } from "../search/Panel";
import { Destination, useTask } from "./Dialogs";
import { bookmarks, download, parse, prepare, type Source } from "./transfer";
import { type Apply, home, under, path, label, pick } from "./tree";
import type { Library, Item, Space } from "../api/client";

type Props = {
  lib: Library;
  space: Space;
  base: string[];
  selection: Item[];
  visible: Item[];
  all: boolean;
  apply: Apply;
  close: () => void;
  go: (id: string, p?: string[]) => void;
};
export function Transfer({
  lib,
  space,
  base,
  selection,
  visible,
  all,
  apply,
  close,
  go,
}: Props) {
  const [out, mode] = useState(!!selection.length);
  const [range, setRange] = useState(
    selection.length ? "selected" : base.length ? "folder" : "visible",
  );
  const [format, setFormat] = useState<"html" | "json">("html");
  const initial = space.Archived
    ? { id: lib.Spaces.find((s) => !s.Archived)!.ID, p: [] }
    : { id: space.ID, p: base };
  const [target, setTarget] = useState(initial);
  const [more, links] = useState(false),
    [sensitive, allow] = useState(false);
  const [file, load] = useState<Source>(),
    [restore, setRestore] = useState(false),
    [copies, copy] = useState(false);
  const { pending, run, message, say } = useTask();
  const full = range === "full";
  const subset = range === "visible" || range === "selected";
  const items =
    range === "selected"
      ? selection
      : range === "visible"
        ? visible
        : full
          ? lib.Items
          : lib.Items.filter(
              (i) => home(i) === target.id && under(path(i), target.p),
            );
  const ids = new Set(items.map(home));
  const spaces = full
    ? lib.Spaces
    : subset
      ? lib.Spaces.filter((s) => ids.has(s.ID)).map((s) => ({
          ...s,
          Folders: [],
        }))
      : [
          {
            ...pick(lib.Spaces, target.id),
            Folders: pick(lib.Spaces, target.id).Folders.filter((p) =>
              under(p, target.p),
            ),
          },
        ];
  const html =
    out && format === "html" && !full
      ? bookmarks(spaces, items, more, sensitive)
      : undefined;
  const plan = useMemo(
    () =>
      file &&
      prepare(lib, file, target.id, restore ? [] : target.p, restore, copies),
    [lib, file, target, restore, copies],
  );
  const destination = (include = false) => (
    <Destination
      lib={lib}
      id={target.id}
      folder={target.p}
      change={(id, p) => {
        allow(false);
        setTarget({ id, p });
      }}
      all={include}
    />
  );
  return (
    <Panel
      title="导入与导出"
      close={() => {
        if (!pending) close();
      }}
    >
      <div className="choices">
        {["导入", "导出"].map((s, n) => (
          <button
            key={s}
            disabled={pending}
            aria-pressed={out === !!n}
            onClick={() => {
              mode(!!n);
              say("");
              setTarget(n ? { id: space.ID, p: base } : initial);
              allow(false);
            }}
          >
            {n ? <Download /> : <Upload />}
            {s}
          </button>
        ))}
      </div>
      <div className="shelf">
        {out ? (
          <>
            <label>
              导出范围
              <select
                aria-label="导出范围"
                value={range}
                onChange={(e) => {
                  setRange(e.target.value);
                  allow(false);
                }}
              >
                {selection.length > 0 && (
                  <option value="selected">仅所选资源</option>
                )}
                <option value="visible">
                  当前显示的资源{all ? "（跨空间）" : ""}
                </option>
                <option value="folder">指定空间或文件夹（含子目录）</option>
                <option value="full">完整 JSON 备份（含已归档）</option>
              </select>
            </label>
            {range === "folder" && destination(true)}
            {!full && (
              <label>
                文件格式
                <select
                  aria-label="文件格式"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as "html" | "json")}
                >
                  <option value="html">浏览器书签 · HTML</option>
                  <option value="json">麻薯屋资源 · JSON</option>
                </select>
              </label>
            )}
            {html ? (
              <>
                <small>
                  保留名称、网址和目录层级，不写入笔记、标签、文档或登录状态。可在
                  Chrome 书签管理器中导入。
                </small>
                <label className="tick">
                  <input
                    type="checkbox"
                    checked={more}
                    onChange={(e) => {
                      allow(false);
                      links(e.target.checked);
                    }}
                  />
                  包含所有环境地址
                </label>
                {!!html.flagged && (
                  <div className="notice">
                    <label className="tick">
                      <input
                        type="checkbox"
                        checked={sensitive}
                        onChange={(e) => allow(e.target.checked)}
                      />
                      包含 {html.flagged} 个可能敏感的网址
                    </label>
                    内网、含参数或片段等地址默认跳过。识别可能不完整，迁移前请自行核对。
                  </div>
                )}
              </>
            ) : (
              <div className="notice">
                JSON 保留笔记、文档、标签、图标和所有环境网址。
                {full ? "包含已归档的空间。" : ""}
                请妥善保管，不包含账号密码或登录凭据配置。
              </div>
            )}
            <button
              className="primary"
              disabled={!full && !(html ? html.count : items.length)}
              onClick={() =>
                download(
                  html ? "html" : "json",
                  html?.data ??
                    JSON.stringify(
                      { format: "mochidock/1", spaces, items },
                      null,
                      2,
                    ),
                )
              }
            >
              <Download />
              导出 {html ? "HTML" : "JSON"} · {html ? html.count : items.length}{" "}
              项
            </button>
          </>
        ) : (
          <>
            <label className="book-file">
              <FileUp />
              选择浏览器书签 HTML 或麻薯屋 JSON
              <input
                type="file"
                disabled={pending}
                accept=".html,.htm,.json"
                aria-label="选择导入文件"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  e.target.value = "";
                  load(undefined);
                  run(async () => {
                    if (f.size > 32 * 1024 * 1024)
                      throw Error("文件超过 32 MiB");
                    const source = parse(await f.text());
                    load(source);
                    setRestore(source.kind === "备份");
                    copy(source.kind === "备份" && !lib.Items.length);
                  });
                }}
              />
            </label>
            {!file && (
              <small>
                在 Chrome
                书签管理器中选择「导出书签」，再选择导出的文件。预览在本机完成，确认后才会写入。
              </small>
            )}
            {file?.kind === "备份" && (
              <label className="tick">
                <input
                  type="checkbox"
                  checked={restore}
                  onChange={(e) => setRestore(e.target.checked)}
                />
                按备份中的工作空间恢复，同名空间合并
              </label>
            )}
            {!restore && destination()}
            {file && plan && (
              <>
                <div className="import-preview">
                  <b>
                    {file.kind} · 预计新增 {plan.items.length} 项
                  </b>
                  <small>
                    原始 {file.items.length + file.skipped} 项 · 重复{" "}
                    {plan.duplicates} 项 · 跳过无效网址 {file.skipped} 项
                  </small>
                  {plan.items.slice(0, 5).map((i) => (
                    <div key={i.ID}>
                      <strong>{i.Name}</strong>
                      <small>
                        {pick(plan.spaces, home(i)).Name} / {label(path(i))}
                      </small>
                    </div>
                  ))}
                  {plan.items.length > 5 && (
                    <small>另有 {plan.items.length - 5} 项</small>
                  )}
                </div>
                {!!plan.duplicates && (
                  <label className="tick">
                    <input
                      type="checkbox"
                      checked={copies}
                      onChange={(e) => copy(e.target.checked)}
                    />
                    重复网址也保留副本
                  </label>
                )}
                <small>
                  同一文件夹内按环境网址去重。只新增，不替换已有资源。
                  {restore ? "已有空间保留当前归档状态。" : ""}
                </small>
                <button
                  className="primary"
                  disabled={
                    pending ||
                    (!plan.items.length &&
                      JSON.stringify(lib.Spaces) ===
                        JSON.stringify(plan.spaces))
                  }
                  onClick={() =>
                    run(async () => {
                      await apply(plan.spaces, plan.items);
                      go(plan.first);
                    })
                  }
                >
                  <Upload />
                  {pending ? "正在导入…" : "确认导入"}
                </button>
              </>
            )}
          </>
        )}
        {message && <span role="alert">{message}</span>}
      </div>
    </Panel>
  );
}
