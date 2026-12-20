import { dragType } from "../library/Directory";
import { useResourcePopover } from "./useResourcePopover";
import { useState, type Dispatch, type SetStateAction } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Ellipsis,
  Folder,
  Star,
  X,
} from "lucide-react";
import { Logo } from "./Logo";
import type { Item, Link } from "./model";
const go = (l: Link) => (
  <a href={l.URL} target="_blank" rel="noreferrer" key={l.URL + l.Label}>
    {l.Label}
    <ArrowUpRight size={15} />
  </a>
);
export function ResourceCard({
  item: i,
  location,
  movable,
  selected,
  toggle,
  open,
  commit,
  error,
  filter,
  details,
  show,
}: {
  item: Item;
  location: string;
  movable: boolean;
  selected?: boolean;
  toggle: () => void;
  open: (item: Item) => void;
  commit: (item: Item) => Promise<void>;
  error: (message: string) => void;
  filter: (tag: string) => void;
  details: string;
  show: Dispatch<SetStateAction<string>>;
}) {
  const [copied, copy] = useState("");
  const active = details === i.ID;
  const pop = useResourcePopover(i.ID, active, show);
  return (
    <article
      ref={pop.card}
      draggable={movable}
      onDragStart={(e) => {
        if (!movable) return;
        pop.dismiss();
        e.dataTransfer.setData(dragType, i.ID);
        e.dataTransfer.effectAllowed = "move";
      }}
      data-open={active && selected === undefined}
      data-selected={selected}
      onPointerEnter={(e) => {
        if (selected === undefined && e.pointerType === "mouse") pop.enter();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") pop.leave();
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) pop.dismiss();
      }}
    >
      {selected !== undefined && (
        <button
          className="mark-item"
          aria-label={"选择 " + i.Name}
          aria-pressed={selected}
          onClick={toggle}
        >
          {selected ? "✓" : ""}
        </button>
      )}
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
            commit({ ...i, Star: !i.Star }).catch((e) => error(e.message))
          }
        >
          <Star />
        </button>
        <button
          title="编辑资源"
          onClick={() => {
            pop.dismiss();
            open(i);
          }}
        >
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
          ref={pop.trigger}
          aria-expanded={active}
          aria-controls={"links-" + i.ID}
          onClick={pop.toggle}
        >
          <Folder />
          <span className="card-path" title={location}>
            {location || "未分组"}
          </span>
          <ChevronDown />
        </button>
        {go(i.Links[0])}
      </div>
      {active && (
        <div
          className="sheet-backdrop"
          aria-hidden="true"
          onClick={pop.dismiss}
        />
      )}
      {active && (
        <aside
          className="popover"
          ref={pop.panel}
          aria-label={i.Name + " 快捷访问"}
          id={"links-" + i.ID}
        >
          <div className="line popover-head">
            <b>{i.Name} · 环境入口</b>
            <button title="关闭快捷访问" onClick={pop.dismiss}>
              <X />
            </button>
          </div>
          {i.Links.map((l) => (
            <div className="line" key={l.URL + l.Label}>
              <a
                className="destination"
                href={l.URL}
                target="_blank"
                rel="noreferrer"
              >
                <span>
                  <strong>{l.Label}</strong>
                  <small>{l.URL}</small>
                </span>
                <ArrowUpRight />
              </a>
              <button
                title="复制地址"
                aria-label={"复制" + l.Label + "地址"}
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
  );
}
