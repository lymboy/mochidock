import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Download,
  Ellipsis,
  Folder,
  Grid2X2,
  Grid3X3,
  List,
  Plus,
  Search,
  Star,
  Trash2,
  WandSparkles,
  X,
  Moon,
  Sun,
  Heart,
  Tags,
  Copy,
  Layers,
} from "lucide-react";
import {
  blank,
  demo,
  icon,
  list,
  preview,
  save,
  type Item,
  type Link,
} from "./store";
import "./style.css";

const go = (l: Link) => (
  <a href={l.URL} target="_blank" rel="noreferrer" key={l.URL + l.Label}>
    {l.Label}
    <ArrowUpRight size={15} />
  </a>
);
function Logo({ item: i }: { item: Item }) {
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
function Editor({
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
          <div key={n} className="row">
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

const views = [Grid2X2, Grid3X3, List];
function App() {
  const [items, update] = useState<Item[]>([]),
    [ready, loaded] = useState(false),
    [err, error] = useState(""),
    [edit, open] = useState<Item>(),
    [q, query] = useState(""),
    [group, choose] = useState(""),
    [tag, filter] = useState(""),
    [stars, fav] = useState(false),
    [view, change] = useState(Number(localStorage.view) || 0),
    [dark, theme] = useState(localStorage.theme === "dark"),
    [details, show] = useState(""),
    [copied, copy] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    list()
      .then((x) => {
        update(x);
        loaded(true);
      })
      .catch((e) => error(e.message));
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  const groups = [...new Set(items.map((x) => x.Group || "未分组"))],
    tags = [...new Set(items.flatMap((x) => x.Tags))];
  const visible = items.filter(
    (i) =>
      (!stars || i.Star) &&
      (!group || (i.Group || "未分组") === group) &&
      (!tag || i.Tags.includes(tag)) &&
      [
        i.Name,
        i.Group,
        i.Description,
        ...i.Tags,
        i.Notes,
        ...[...i.Links, ...i.Docs].flatMap((x) => [x.Label, x.URL]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const reset = () => {
    query("");
    choose("");
    filter("");
    fav(false);
  };
  async function commit(i: Item, remove = false) {
    await save(i, remove);
    update(await list());
    open(undefined);
    error("");
    if (remove || !i.Version) reset();
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(items, null, 2)], { type: "application/json" }),
    );
    a.download = "mochidock.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <header>
        <nav>
          <div className="brand">
            <img src="./bunny.svg" alt="" />
            MochiDock
          </div>
          <div className="tools">
            <button title="导出 JSON" onClick={download} disabled={!ready}>
              <Download />
            </button>
            <button title="切换主题" onClick={() => theme(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="primary"
              disabled={!ready}
              onClick={() => open({ ...blank(), Group: group })}
            >
              <Plus />
              添加资源
            </button>
          </div>
        </nav>
      </header>
      <main>
        <div className="hero">
          <section>
            <h1>
              我的资源坞<span>.</span>
            </h1>
            <p>收好每一个常用入口，随时出发。</p>
            <div className="search">
              <Search />
              <input
                ref={input}
                placeholder="搜索名称、标签、网址或笔记…"
                value={q}
                onChange={(e) => query(e.target.value)}
              />
              {q ? (
                <button title="清空搜索" onClick={() => query("")}>
                  <X />
                </button>
              ) : (
                <kbd>⌘ K</kbd>
              )}
            </div>
          </section>
          <img src="./studio.svg" alt="戴着星星发夹的麻薯兔在使用电脑" />
        </div>
        <div className="bar">
          <div className="groups">
            <button
              className={!group && !stars ? "active" : ""}
              onClick={reset}
            >
              <Layers />
              全部 <small>{items.length}</small>
            </button>
            <button
              className={stars ? "active" : ""}
              onClick={() => {
                choose("");
                fav(!stars);
              }}
            >
              <Star />
              收藏
            </button>
            {groups.map((g) => (
              <button
                key={g}
                className={group === g ? "active" : ""}
                onClick={() => {
                  fav(false);
                  choose(g);
                }}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="tools">
            <label className="filter">
              <Tags />
              {tag || "标签"}
              <ChevronDown />
              <select
                aria-label="筛选标签"
                value={tag}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">全部标签</option>
                {tags.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <div className="views">
              {views.map((Icon, n) => (
                <button
                  title={["方块", "平铺", "列表"][n]}
                  key={n}
                  className={view === n ? "on" : ""}
                  onClick={() => {
                    localStorage.view = n;
                    change(n);
                  }}
                >
                  <Icon />
                </button>
              ))}
            </div>
          </div>
        </div>
        {err && <p role="alert">{err}</p>}
        <div className={"grid v" + view}>
          {visible.map((i) => (
            <article key={i.ID}>
              <div className="top">
                <a
                  className="name"
                  href={i.Links[0].URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Logo item={i} />
                  <strong>{i.Name}</strong>
                </a>
                <button
                  title="切换收藏"
                  className={i.Star ? "star" : ""}
                  onClick={() =>
                    commit({ ...i, Star: !i.Star }).catch((e) =>
                      error(e.message),
                    )
                  }
                >
                  <Star />
                </button>
                <button title="编辑资源" onClick={() => open(i)}>
                  <Ellipsis />
                </button>
              </div>
              <p title={i.Description}>
                {i.Description || new URL(i.Links[0].URL).hostname}
              </p>
              <div className="tags">
                {i.Tags.map((t) => (
                  <button key={t} onClick={() => filter(t)}>
                    {t}
                  </button>
                ))}
              </div>
              <div className="bottom">
                <button
                  title="查看环境、文档和笔记"
                  onClick={() => show(details === i.ID ? "" : i.ID)}
                >
                  <Folder />
                  {i.Group || "未分组"}
                  <ChevronDown />
                </button>
                {go(i.Links[0])}
              </div>
              {details === i.ID && (
                <aside>
                  <b>环境入口</b>
                  {i.Links.map((l) => (
                    <div className="line" key={l.URL + l.Label}>
                      {go(l)}
                      <button
                        title="复制地址"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(l.URL);
                            copy(l.URL);
                          } catch {
                            error("请使用浏览器复制链接");
                          }
                        }}
                      >
                        {copied === l.URL ? <Check /> : <Copy />}
                      </button>
                    </div>
                  ))}
                  {i.Docs.length > 0 && (
                    <b>
                      <BookOpen />
                      文档
                    </b>
                  )}
                  {i.Docs.map(go)}
                  {i.Notes && (
                    <>
                      <b>笔记</b>
                      <div>{i.Notes}</div>
                    </>
                  )}
                </aside>
              )}
            </article>
          ))}
        </div>
        {ready && !visible.length && (
          <div className="empty">
            <img src="./bunny.svg" width="84" />
            <h2>{items.length ? "没有匹配的资源" : "从第一个常用网址开始"}</h2>
            <button onClick={() => (items.length ? reset() : open(blank()))}>
              {items.length ? "清除筛选" : "添加第一个资源"}
            </button>
          </div>
        )}
        <div className="foot">
          <Heart />
          {demo
            ? "演示模式 · 改动仅保存在当前浏览器，网址解析需自托管"
            : "MochiDock · 个人资源收藏夹"}
          <a href="https://github.com/lymboy/mochidock">
            GitHub <ArrowUpRight />
          </a>
        </div>
      </main>
      {edit && (
        <Editor
          item={edit}
          groups={groups}
          commit={commit}
          close={() => open(undefined)}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
