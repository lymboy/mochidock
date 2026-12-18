import { useEffect, useState, useRef } from "react";
import { Plus, Trash2, WandSparkles, X } from "lucide-react";
import { demo, preview, type Item } from "../../store";
import { Logo } from "./Logo";
export function Editor({
  item,
  groups,
  commit,
  close,
}: {
  item: Item;
  groups: string[];
  commit: (i: Item, remove?: boolean) => Promise<void>;
  close: () => void;
}) {
  const [i, set] = useState(item),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [deleting, confirm] = useState(false);
  const [tags, tag] = useState(i.Tags.join(", "));
  const [expanded, expand] = useState<number>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const patch = (x: Partial<Item>) => set((prev) => ({ ...prev, ...x }));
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
                  onChange={(e) =>
                    patch({
                      [k]: rows.map((x, j) =>
                        n === j ? { ...x, [f]: e.target.value } : x,
                      ),
                    })
                  }
                />
              ))}
              {!n && !isDoc ? (
                !demo && (
                  <button
                    title="解析网址"
                    type="button"
                    onClick={() =>
                      run(async () => {
                        const data = await preview(l.URL);
                        patch({
                          Name: i.Name || data.Name || "",
                          Description: i.Description || data.Description || "",
                          Logo: i.Logo || data.Logo || "",
                        });
                        say(
                          data.Name || data.Description || data.Logo
                            ? "已尝试补全空白字段，请核对"
                            : "页面未提供元数据",
                        );
                      })
                    }
                  >
                    <WandSparkles />
                    解析
                  </button>
                )
              ) : (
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
              Tags: [...new Set(tags.split(/[,，\s]+/).filter(Boolean))],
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
          <div className="row">
            <label>
              分组
              <input
                list="groups"
                value={i.Group}
                placeholder="选择或新建"
                onChange={(e) => patch({ Group: e.target.value })}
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
                onChange={(e) => tag(e.target.value)}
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
