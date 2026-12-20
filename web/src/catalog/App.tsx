import { useEffect, useMemo, useRef, useState } from "react";
import {
  Grid2X2,
  Grid3X3,
  List,
  ArrowDownUp,
  FolderTree,
  ListChecks,
  MoveRight,
  Archive,
  Sun,
  Moon,
  Plus,
  Layers,
  Star,
  Tags,
  ChevronDown,
  Heart,
  ArrowUpRight,
  CircleUserRound,
} from "lucide-react";
import {
  blank,
  demo,
  library,
  apply,
  save,
  accountPage,
  type Item,
} from "../../store";
import { Editor } from "./Editor";
import { ResourceCard } from "./ResourceCard";
import { useCardWindow } from "./useCardWindow";
import { Finder } from "../search/Finder";
import { Panel, Reader } from "../search/Panel";
import { index, find, type Action, type Hit } from "../search/local";
import type { Library, Space } from "../api/client";
import {
  empty,
  initial,
  pick,
  home,
  folders,
  same,
  path,
  under,
  place,
} from "../library/tree";
import { Directory } from "../library/Directory";
import { Spaces, Organize } from "../library/Dialogs";
import { Transfer } from "../library/TransferPanel";
import "../library/library.css";
const views = [Grid2X2, Grid3X3, List];
export function App() {
  const [lib, update] = useState<Library>(empty),
    [space, switchTo] = useState("default"),
    [allArchived, includeArchived] = useState(false),
    [directory, browse] = useState(false),
    [base, enter] = useState<string[]>([]),
    [deep, descend] = useState(false),
    [batch, selecting] = useState(false),
    [selected, select] = useState<string[]>([]),
    [panel, dialog] = useState<
      "" | "spaces" | "new" | "rename" | "move" | "transfer"
    >(""),
    [ready, loaded] = useState(false),
    [err, error] = useState(""),
    [edit, open] = useState<Item>(),
    [q, query] = useState(""),
    [tag, filter] = useState(""),
    [stars, fav] = useState(false),
    [view, change] = useState(Number(localStorage.view) || 0),
    [dark, theme] = useState(localStorage.theme === "dark"),
    [details, show] = useState(""),
    [reader, read] = useState<{ item: Item; hit: Hit }>(),
    [settings, setSettings] = useState(location.hash === "#settings"),
    [account, setAccount] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    accountPage()
      .then((url) => {
        setAccount(url);
        return library();
      })
      .then((x) => {
        update(x);
        switchTo(initial(x));
        if (
          localStorage.getItem("mochi.start") === "ask" &&
          x.Spaces.filter((s) => !s.Archived).length > 1
        )
          dialog("spaces");
        loaded(true);
      })
      .catch((e) => error(e.message));
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted && !demo) location.reload();
    };
    window.addEventListener("pageshow", restore);
    window.addEventListener("keydown", key);
    const route = () => setSettings(location.hash === "#settings");
    window.addEventListener("hashchange", route);
    return () => {
      window.removeEventListener("hashchange", route);
      window.removeEventListener("keydown", key);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  const current = pick(lib.Spaces, space);
  const all = space === "all";
  const scope = useMemo(
    () => ({
      space: all ? "" : space,
      archived: all ? allArchived : current.Archived,
      folder: directory ? base : [],
      direct: directory && !deep && !q.trim(),
    }),
    [
      all,
      space,
      allArchived,
      current.Archived,
      directory,
      base,
      deep,
      !!q.trim(),
    ],
  );
  const names = useMemo(
    () => new Map(lib.Spaces.map((s) => [s.ID, s.Name])),
    [lib.Spaces],
  );
  const pool = useMemo(() => {
    const allowed = new Set(
      lib.Spaces.filter((s) =>
        all ? allArchived || !s.Archived : s.ID === space,
      ).map((s) => s.ID),
    );
    return lib.Items.filter((i) => allowed.has(home(i)));
  }, [lib, all, allArchived, space]);
  const items = useMemo(
    () =>
      pool.filter(
        (i) =>
          under(path(i), scope.folder) &&
          (!scope.direct || path(i).length === scope.folder.length),
      ),
    [pool, scope],
  );
  const paths = useMemo(
    () => folders(current, lib.Items),
    [current, lib.Items],
  );
  const children = paths.filter(
    (p) => p.length === base.length + 1 && under(p, base),
  );
  const tags = [...new Set(items.flatMap((x) => x.Tags))];
  const entries = useMemo(() => index(items), [items]);
  const byID = useMemo(() => new Map(items.map((i) => [i.ID, i])), [items]);
  const local = useMemo(
    () => find(entries, q, !!account),
    [entries, q, account],
  );
  const matched = q.trim()
    ? local.matches.map((hit) => byID.get(hit.id)!)
    : items;
  const visible = matched.filter(
    (i) => (!stars || i.Star) && (!tag || i.Tags.includes(tag)),
  );
  const { count, next, sentinel } = useCardWindow(
    visible.length,
    JSON.stringify([q, stars, tag, scope]),
  );
  const reset = () => {
    query("");
    select([]);
    filter("");
    fav(false);
  };
  async function commit(i: Item, remove = false) {
    await save(i, remove);
    const data = await library();
    update(data);
    if (
      !remove &&
      ((home(i) !== space && !all) || (directory && !same(path(i), base)))
    )
      navigate(home(i), directory ? path(i) : undefined);
    open(undefined);
    error("");
    if (remove || !i.Version) reset();
  }
  const close = () => dialog("");
  function navigate(id: string, p?: string[]) {
    includeArchived(false);
    switchTo(id);
    localStorage.setItem("mochi.last", id);
    if (id !== "all") localStorage.setItem("mochi.target", id);
    enter(p ?? []);
    browse(!!p);
    descend(false);
    reset();
    selecting(false);
    show("");
    read(undefined);
    close();
  }
  const locationName = (i: Item) =>
    [...(all ? [names.get(home(i))] : []), ...path(i)].join(" / ");
  const target = all
    ? pick(
        lib.Spaces.filter((s) => !s.Archived),
        localStorage.getItem("mochi.target") || "",
      )
    : current;
  const writable = target.Archived
    ? lib.Spaces.find((s) => !s.Archived)!
    : target;
  const create = () =>
    open(
      place(blank(), writable.ID, directory && !target.Archived ? base : []),
    );
  const selectedIDs = useMemo(() => new Set(selected), [selected]);
  const chosen = lib.Items.filter((i) => selectedIDs.has(i.ID));
  const saveBatch = async (Spaces: Space[], Items: Item[]) => {
    const data = { Version: lib.Version, Spaces, Items };
    if (
      new Blob([JSON.stringify(data)]).size > 32 * 1024 * 1024 ||
      Items.length > 20000
    )
      throw Error("一次最多 2 万条、32 MiB，请分批导入");
    await apply(data);
    update(await library());
    select([]);
    selecting(false);
  };
  function layout(n: number) {
    localStorage.view = n;
    change(n);
  }
  function run(action: Action) {
    query("");
    switch (action) {
      case "settings":
        location.hash = "settings";
        break;
      case "create":
        create();
        break;
      case "favorites":
        reset();
        fav(true);
        break;
      case "theme":
        theme(!dark);
        break;
      case "export":
        dialog("transfer");
        break;
      case "account":
        if (account) location.assign(account);
        break;
      default:
        layout({ grid: 0, tiles: 1, list: 2 }[action]);
    }
  }
  async function inspect(hit: Hit) {
    let item = byID.get(hit.id);
    if (item?.Version !== hit.version) {
      try {
        const next = await library();
        update(next);
        item = next.Items.find(
          (i) =>
            i.ID === hit.id &&
            (all || home(i) === space) &&
            (scope.archived || !pick(next.Spaces, home(i)).Archived),
        );
      } catch (e) {
        error((e as Error).message);
        return;
      }
    }
    if (!item || item.Version !== hit.version) {
      error("资源已更新，请重新搜索");
      return;
    }
    read({ item, hit });
  }
  return (
    <>
      <header>
        <nav>
          <button
            className="brand"
            title="工作空间"
            aria-label="工作空间"
            disabled={!ready}
            onClick={() => dialog("spaces")}
          >
            <img src="./bunny.svg" alt="" />
            <span>
              {!all && lib.Spaces.length === 1 && current.Name === "默认空间"
                ? "MochiDock"
                : all
                  ? "全部空间"
                  : current.Name}
            </span>
            <ChevronDown />
          </button>
          <div className="tools">
            {account && (
              <a href={account} title="账号与退出" aria-label="账号与退出">
                <CircleUserRound />
              </a>
            )}
            <button
              title="导入与导出"
              aria-label="导入与导出"
              onClick={() => dialog("transfer")}
              disabled={!ready}
            >
              <ArrowDownUp />
              <span className="transfer-label">导入与导出</span>
            </button>
            <button title="切换主题" onClick={() => theme(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="primary add-resource"
              aria-label="添加资源"
              disabled={!ready}
              onClick={() => create()}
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
            <Finder
              input={input}
              q={q}
              query={(v) => {
                query(v);
                select([]);
              }}
              local={local}
              scope={scope}
              origin={(id) => {
                const i = byID.get(id);
                return i && locationName(i) ? locationName(i) + " · " : "";
              }}
              run={run}
              read={inspect}
              ready={ready}
            />
          </section>
          <img src="./studio.svg" alt="戴着星星发夹的麻薯兔在使用电脑" />
        </div>
        {ready && (
          <div className="library-bar">
            <div className="bar">
              <div className="groups">
                <button
                  className={!directory && !stars ? "active" : ""}
                  onClick={() => navigate(space)}
                  title="忽略目录层级，展开所有资源"
                >
                  <Layers />
                  全部 <small>{pool.length}</small>
                </button>
                {!all && (
                  <button
                    className={directory ? "active" : ""}
                    onClick={() => navigate(space, directory ? undefined : [])}
                  >
                    <FolderTree />
                    目录
                  </button>
                )}
                <button
                  className={stars ? "active" : ""}
                  onClick={() => {
                    fav(!stars);
                    select([]);
                  }}
                >
                  <Star />
                  收藏
                </button>
                {all && (
                  <button
                    aria-pressed={allArchived}
                    className={allArchived ? "active" : ""}
                    onClick={() => {
                      includeArchived(!allArchived);
                      reset();
                    }}
                  >
                    <Archive />
                    包含已归档
                  </button>
                )}
                <button
                  onClick={() => {
                    selecting(!batch);
                    select([]);
                  }}
                  className={batch ? "active" : ""}
                >
                  <ListChecks />
                  {batch ? "完成" : "多选"}
                </button>
              </div>
              <div className="tools">
                <label className="filter">
                  <Tags />
                  {tag || "标签"}
                  <ChevronDown />
                  <select
                    aria-label="筛选标签"
                    value={tag}
                    onChange={(e) => {
                      filter(e.target.value);
                      select([]);
                    }}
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
                      onClick={() => layout(n)}
                    >
                      <Icon />
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {!all && current.Archived && (
              <div className="notice">
                正在查看已归档空间 · {current.Name}{" "}
                <button onClick={() => dialog("spaces")}>管理空间</button>
              </div>
            )}
            {directory && (
              <Directory
                root={current.Name}
                base={base}
                branches={children}
                pool={pool}
                deep={deep}
                search={!!q.trim()}
                go={(p) => navigate(space, p)}
                organize={dialog}
                toggle={(v) => {
                  descend(v);
                  select([]);
                }}
                move={async (i, p) => {
                  await saveBatch(lib.Spaces, [place(i, space, p)]);
                }}
              />
            )}
            {batch && (
              <div className="batch">
                <button
                  onClick={() =>
                    select(selected.length ? [] : visible.map((i) => i.ID))
                  }
                >
                  {selected.length ? "取消选择" : "全选当前结果"}
                </button>
                <small>已选 {selected.length} 项</small>
                <button
                  disabled={!chosen.length}
                  onClick={() => dialog("move")}
                >
                  <MoveRight />
                  移动
                </button>
                <button
                  disabled={!chosen.length}
                  onClick={() => dialog("transfer")}
                >
                  <ArrowDownUp />
                  导出
                </button>
              </div>
            )}
          </div>
        )}
        {err && (
          <p role="alert">
            {err} <button onClick={() => location.reload()}>重新加载</button>
          </p>
        )}
        <div className={"grid v" + view}>
          {visible.slice(0, count).map((i) => (
            <ResourceCard
              key={i.ID}
              item={i}
              location={locationName(i)}
              movable={directory && !batch}
              selected={batch ? selectedIDs.has(i.ID) : undefined}
              toggle={() =>
                select((ids) =>
                  ids.includes(i.ID)
                    ? ids.filter((id) => id !== i.ID)
                    : [...ids, i.ID],
                )
              }
              open={open}
              commit={commit}
              error={error}
              filter={(v) => {
                filter(v);
                select([]);
              }}
              details={details}
              show={show}
            />
          ))}
        </div>
        {count < visible.length && (
          <button className="more-cards" ref={sentinel} onClick={next}>
            显示更多 · {count} / {visible.length}
          </button>
        )}
        {ready &&
          !visible.length &&
          !(directory && children.length && !q.trim()) && (
            <div className="empty">
              <img src="./bunny.svg" width="84" />
              <h2>
                {items.length ? "没有匹配的资源" : "从第一个常用网址开始"}
              </h2>
              <button onClick={() => (items.length ? reset() : create())}>
                {items.length ? "清除筛选" : "添加第一个资源"}
              </button>
            </div>
          )}
        <div className="foot">
          <a href="#settings">用户设置</a>
          <Heart />
          {demo
            ? "演示模式 · 改动仅保存在当前浏览器，网址解析需自托管"
            : "MochiDock · 个人资源收藏夹"}
          <a href="https://github.com/lymboy/mochidock">
            GitHub <ArrowUpRight />
          </a>
        </div>
      </main>
      {settings && (
        <Panel
          title="用户设置"
          close={() => {
            history.replaceState(null, "", location.pathname + location.search);
            setSettings(false);
          }}
        >
          <small>外观偏好保存在当前浏览器</small>
          <button
            onClick={() => {
              history.replaceState(
                null,
                "",
                location.pathname + location.search,
              );
              setSettings(false);
              dialog("spaces");
            }}
          >
            <Layers />
            管理工作空间
          </button>
          <b>主题</b>
          <div className="choices">
            {["浅色", "深色"].map((name, n) => (
              <button
                key={name}
                aria-pressed={dark === !!n}
                onClick={() => theme(!!n)}
              >
                {name}
              </button>
            ))}
          </div>
          <b>资源布局</b>
          <div className="choices">
            {views.map((Icon, n) => (
              <button
                key={n}
                aria-pressed={view === n}
                onClick={() => layout(n)}
              >
                <Icon />
                {["方块", "平铺", "列表"][n]}
              </button>
            ))}
          </div>
          {account && (
            <a href={account}>
              <CircleUserRound />
              账号与退出
              <ArrowUpRight />
            </a>
          )}
        </Panel>
      )}
      {panel === "spaces" && (
        <Spaces
          lib={lib}
          active={space}
          close={close}
          select={(id) => navigate(id)}
          apply={saveBatch}
        />
      )}
      {(panel === "new" || panel === "rename" || panel === "move") && (
        <Organize
          lib={lib}
          space={panel === "move" ? writable : target}
          base={base}
          mode={panel}
          items={chosen}
          close={close}
          go={navigate}
          apply={saveBatch}
        />
      )}
      {panel === "transfer" && (
        <Transfer
          lib={lib}
          space={target}
          base={base}
          selection={chosen}
          visible={visible}
          all={all}
          close={close}
          go={navigate}
          apply={saveBatch}
        />
      )}
      {reader && (
        <Reader
          {...reader}
          q={q}
          close={() => read(undefined)}
          edit={() => {
            open(reader.item);
            read(undefined);
          }}
        />
      )}
      {edit && (
        <Editor
          item={edit}
          lib={lib}
          commit={commit}
          close={() => open(undefined)}
        />
      )}
    </>
  );
}
