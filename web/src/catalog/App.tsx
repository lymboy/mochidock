import { useEffect, useRef, useState } from "react";
import {
  Grid2X2,
  Grid3X3,
  List,
  Download,
  Sun,
  Moon,
  Plus,
  Search,
  X,
  Layers,
  Star,
  Tags,
  ChevronDown,
  Heart,
  ArrowUpRight,
  CircleUserRound,
} from "lucide-react";
import { blank, demo, list, save, accountPage, type Item } from "../../store";
import { Editor } from "./Editor";
import { ResourceCard } from "./ResourceCard";
const views = [Grid2X2, Grid3X3, List];
export function App() {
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
    [account, setAccount] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    accountPage()
      .then((url) => {
        setAccount(url);
        return list();
      })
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
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && !demo) location.reload();
    };
    window.addEventListener("pageshow", restore);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("pageshow", restore);
    };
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
            {account && (
              <a href={account} title="账号与退出" aria-label="账号与退出">
                <CircleUserRound />
              </a>
            )}
            <button title="导出 JSON" onClick={download} disabled={!ready}>
              <Download />
            </button>
            <button title="切换主题" onClick={() => theme(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="primary add-resource"
              aria-label="添加资源"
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
        {err && (
          <p role="alert">
            {err} <button onClick={() => location.reload()}>重新加载</button>
          </p>
        )}
        <div className={"grid v" + view}>
          {visible.map((i) => (
            <ResourceCard
              key={i.ID}
              item={i}
              open={open}
              commit={commit}
              error={error}
              filter={filter}
              details={details}
              show={show}
            />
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
