import { useEffect, useState, useRef } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { Library } from "../api/client";
import { home, path, folders, label, pick, place } from "../library/tree";
import type { Item } from "../../store";
import { Logo } from "./Logo";
import { useResourceDraft } from "./useResourceDraft";
export function Editor({
  item,
  lib,
  commit,
  close,
}: {
  item: Item;
  lib: Library;
  commit: (i: Item, remove?: boolean) => Promise<void>;
  close: () => void;
}) {
  const { item: i, patch, status, guideStatus, flush } = useResourceDraft(item);
  const space = pick(lib.Spaces, home(i));
  const dirs = folders(space, lib.Items);
  const groups = dirs.filter((p) => p.length === 1).map((p) => p[0]);
  const [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [deleting, confirm] = useState(false);
  const [typedTags, tag] = useState<string>();
  const tags = typedTags ?? i.Tags.join(", ");
  const [expanded, expand] = useState<number>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function run(action: () => Promise<void>) {
    wait(true);
    say("");
    try {
      await action();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function links(k: "Links" | "Docs") {
    const rows = i[k],
      isDoc = k === "Docs";
    return (
      <section>
        <div className="line">
          <b>{isDoc ? "关联文档" : "访问地址"}</b>
          {!isDoc && (
            <small className="preview-status" role="status">
              {status}
            </small>
          )}
          <button
            type="button"
            onClick={() => patch({ [k]: [...rows, { Label: "", URL: "" }] })}
          >
            <Plus />
            {isDoc ? "添加文档" : "添加环境"}
          </button>
        </div>
        {rows.map((l, n) => (
          <div key={n}>
            <div className="row">
              {(["Label", "URL"] as const).map((f) => (
                <input
                  key={f}
                  required
                  pattern={f === "URL" ? "https?://.+" : ".*\\S.*"}
                  type={f === "URL" ? "url" : "text"}
                  aria-label={k + f + n}
                  placeholder={
                    f === "URL" ? "https://…" : isDoc ? "文档名称" : "环境名称"
                  }
                  value={l[f]}
                  onBlur={!isDoc && n === 0 && f === "URL" ? flush : undefined}
                  onChange={(e) =>
                    patch(
                      {
                        [k]: rows.map((x, j) =>
                          n === j ? { ...x, [f]: e.target.value } : x,
                        ),
                      },
                      (e.nativeEvent as InputEvent).inputType ===
                        "insertFromPaste",
                    )
                  }
                />
              ))}
              {(n > 0 || isDoc) && (
                <button
                  type="button"
                  title="移除此行"
                  onClick={() => patch({ [k]: rows.filter((_, j) => j !== n) })}
                >
                  <X />
                </button>
              )}
            </div>
            {isDoc && (
              <div className="document-input">
                <button
                  type="button"
                  aria-expanded={expanded === n}
                  onClick={() => expand(expanded === n ? undefined : n)}
                >
                  {expanded === n
                    ? "收起正文"
                    : i.Docs[n].Body
                      ? "编辑正文"
                      : "添加正文"}
                </button>
                {expanded === n && (
                  <textarea
                    aria-label={"文档正文" + (n + 1)}
                    placeholder="粘贴要检索的正文或摘录，保存在此资源中"
                    value={i.Docs[n].Body ?? ""}
                    onChange={(e) =>
                      patch({
                        Docs: i.Docs.map((d, j) =>
                          j === n ? { ...d, Body: e.target.value } : d,
                        ),
                      })
                    }
                  />
                )}
              </div>
            )}
          </div>
        ))}
      </section>
    );
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() =>
            commit({
              ...i,
              Name: i.Name.trim(),
              Group: i.Group.trim(),
              Parents: i.Group.trim() ? i.Parents : [],
              Tags: [...new Set(i.Tags)],
            }),
          );
        }}
      >
        <fieldset disabled={busy}>
          <div className="line">
            <h2>{item.Version ? "编辑资源" : "添加资源"}</h2>
            <button type="button" title="关闭" onClick={close}>
              <X />
            </button>
          </div>
          {links("Links")}
          {guideStatus && (
            <small className="guide-status" role="status">
              {guideStatus}
            </small>
          )}
          <label>
            名称
            <input
              required
              pattern=".*\S.*"
              value={i.Name}
              placeholder="例如 GitLab"
              onChange={(e) => patch({ Name: e.target.value })}
            />
          </label>
          <label>
            描述
            <input
              value={i.Description}
              placeholder="用一句话记录它的用途"
              onChange={(e) => patch({ Description: e.target.value })}
            />
          </label>
          {(lib.Spaces.length > 1 || dirs.length > 0) && (
            <div className="row destination-select">
              {lib.Spaces.length > 1 && (
                <label>
                  工作空间
                  <select
                    value={space.ID}
                    onChange={(e) => patch(place(i, e.target.value, []))}
                  >
                    {lib.Spaces.filter(
                      (s) => !s.Archived || s.ID === space.ID,
                    ).map((s) => (
                      <option key={s.ID} value={s.ID}>
                        {s.Name}
                        {s.Archived ? "（已归档）" : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {dirs.length > 0 && (
                <label>
                  已有目录
                  <select
                    value={JSON.stringify(path(i))}
                    onChange={(e) =>
                      patch(place(i, space.ID, JSON.parse(e.target.value)))
                    }
                  >
                    {[[], ...dirs].map((p) => (
                      <option key={JSON.stringify(p)} value={JSON.stringify(p)}>
                        {label(p)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}
          <div className="row">
            <label>
              文件夹
              <input
                list="groups"
                value={i.Group}
                placeholder="选择或新建"
                onChange={(e) =>
                  patch({ Group: e.target.value, Parents: i.Parents ?? [] })
                }
              />
            </label>
            <datalist id="groups">
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </datalist>
            <label>
              标签
              <input
                value={tags}
                placeholder="用逗号或空格分隔"
                onChange={(e) => {
                  tag(e.target.value);
                  patch({
                    Tags: e.target.value.split(/[,，\s]+/).filter(Boolean),
                  });
                }}
              />
            </label>
          </div>
          <b>图标</b>
          <div className="row">
            <Logo item={i} />
            {i.Logo.startsWith("data:") ? (
              <button type="button" onClick={() => patch({ Logo: "" })}>
                移除图片
              </button>
            ) : (
              <input
                type="url"
                pattern="https?://.+"
                placeholder="图标网址（可选）"
                value={i.Logo}
                onChange={(e) => patch({ Logo: e.target.value })}
              />
            )}
            <label className="upload">
              上传
              <input
                type="file"
                hidden
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (
                    f.size > 262144 ||
                    !["image/png", "image/jpeg", "image/webp"].includes(f.type)
                  ) {
                    say("请选择 256 KiB 以内的 PNG、JPEG 或 WebP");
                    return;
                  }
                  const r = new FileReader();
                  r.onload = () => patch({ Logo: String(r.result) });
                  r.readAsDataURL(f);
                }}
              />
            </label>
          </div>
          {links("Docs")}
          <label>
            使用笔记
            <textarea
              placeholder="登录步骤、上线流程、注意事项…"
              rows={i.Notes ? 6 : 3}
              value={i.Notes}
              onChange={(e) => patch({ Notes: e.target.value })}
            />
          </label>
          <footer>
            {msg && <p role="alert">{msg}</p>}
            <div className="line">
              {item.Version ? (
                <button
                  className="danger"
                  type="button"
                  onClick={() =>
                    deleting ? run(() => commit(item, true)) : confirm(true)
                  }
                >
                  <Trash2 />
                  {deleting ? "确认删除？" : "删除"}
                </button>
              ) : (
                <span />
              )}
              <button className="primary">
                {busy ? "处理中…" : "保存资源"}
              </button>
            </div>
          </footer>
        </fieldset>
      </form>
    </dialog>
  );
}
