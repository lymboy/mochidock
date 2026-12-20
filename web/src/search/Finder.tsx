import {
  useEffect,
  useRef,
  useState,
  type RefObject,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  CornerDownLeft,
  FileText,
  Layers,
  Search,
  X,
  Zap,
} from "lucide-react";
import { remote, type Scope, type Results } from "../api/client";
import { demo } from "../../store";
import { fold, type Action, type Hit } from "./local";
import "./finder.css";

export function Highlight({ text, query }: { text: string; query: string }) {
  const folded = fold(text),
    terms = fold(query).trim().split(/\s+/).filter(Boolean);
  const output: ReactNode[] = [];
  let start = 0;
  // Bound the number of DOM nodes even for a pasted manual.
  for (let n = 0; n < 48 && start < text.length; n++) {
    let at = text.length,
      length = 0;
    for (const term of terms) {
      const pos = folded.indexOf(term, start);
      if (pos !== -1 && pos < at) {
        at = pos;
        length = term.length;
      }
    }
    if (!length) break;
    output.push(
      text.slice(start, at),
      <mark key={at}>{text.slice(at, at + length)}</mark>,
    );
    start = at + length;
  }
  return (
    <>
      {output}
      {text.slice(start)}
    </>
  );
}

export function Finder({
  input,
  q,
  query,
  local,
  scope,
  origin,
  run,
  read,
  ready,
}: {
  input: RefObject<HTMLInputElement | null>;
  q: string;
  query: (s: string) => void;
  local: Results;
  scope: Scope;
  origin: (id: string) => string;
  run: (a: Action) => void;
  read: (hit: Hit) => void;
  ready: boolean;
}) {
  const [focused, focus] = useState(false),
    [selected, select] = useState(0);
  const [response, setResponse] = useState<{
    local: Results;
    result?: Results;
  }>();
  const root = useRef<HTMLDivElement>(null);
  const invalid = q.trim().split(/\s+/).length > 12;
  const active = focused && ready && !!q.trim();
  useEffect(() => {
    if (!active || demo || invalid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await remote.search(q, controller.signal, scope);
        if (!controller.signal.aborted) setResponse({ local, result });
      } catch {
        if (!controller.signal.aborted) setResponse({ local });
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, q, local, invalid, scope]);
  useEffect(() => {
    const dismiss = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) focus(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  const current = response?.local === local ? response : undefined;
  const results = current?.result ?? local;
  const rows = [
    ...results.actions.map((action) => ({
      title: action.title,
      subtitle: "功能",
      icon: Zap,
      choose: () => run(action.id),
    })),
    ...results.matches.slice(0, 20).map((hit) => ({
      title: hit.title,
      subtitle: origin(hit.id) + hit.field + " · " + hit.snippet,
      icon: hit.document === undefined ? Layers : FileText,
      choose: () => read(hit),
    })),
  ];
  const cursor = selected < rows.length ? selected : 0;
  function choose(n: number) {
    focus(false);
    input.current?.blur();
    rows[n]?.choose();
  }
  return (
    <div className="search" ref={root}>
      <Search />
      <input
        ref={input}
        role="combobox"
        aria-label="全局搜索"
        autoComplete="off"
        aria-autocomplete="list"
        aria-controls={active ? "results" : undefined}
        aria-expanded={active}
        aria-activedescendant={
          active && rows.length ? "match-" + cursor : undefined
        }
        placeholder="搜索名称、文档、笔记或功能…"
        maxLength={128}
        value={q}
        onChange={(e) => {
          query(e.target.value);
          focus(true);
          select(0);
        }}
        onFocus={() => focus(true)}
        onClick={() => focus(true)}
        onBlur={(e) => {
          if (!root.current?.contains(e.relatedTarget)) focus(false);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            if (active) focus(false);
            else query("");
            return;
          }
          if (!rows.length) return;
          if (e.key === "Enter" && active) {
            e.preventDefault();
            choose(cursor);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            focus(true);
            const next =
              (cursor + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
              rows.length;
            select(next);
            document
              .getElementById("match-" + next)
              ?.scrollIntoView({ block: "nearest" });
          }
        }}
      />
      {q ? (
        <button
          title="清空搜索"
          onClick={() => {
            query("");
            input.current?.focus();
          }}
        >
          <X />
        </button>
      ) : (
        <kbd>⌘ K</kbd>
      )}
      {active && (
        <div
          className="finder"
          id="results"
          role="listbox"
          aria-label="搜索结果"
        >
          {invalid ? (
            <div className="finder-label">最多输入 12 个关键词</div>
          ) : (
            <>
              {!rows.length && (
                <div className="finder-label">没有匹配项，试试更短的关键词</div>
              )}
              {rows.map(({ title, subtitle, icon: Icon }, n) => (
                <div key={n}>
                  {n === 0 && !!results.actions.length && (
                    <div className="finder-label">快捷操作</div>
                  )}
                  {n === results.actions.length && (
                    <div className="finder-label">
                      我的资源和文档 · {results.total}
                    </div>
                  )}
                  <button
                    id={"match-" + n}
                    role="option"
                    tabIndex={-1}
                    aria-selected={cursor === n}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(n)}
                  >
                    <Icon />
                    <span>
                      <strong>
                        <Highlight text={title} query={q} />
                      </strong>
                      {n >= results.actions.length && (
                        <small>
                          <Highlight text={subtitle} query={q} />
                        </small>
                      )}
                    </span>
                    {cursor === n ? <CornerDownLeft /> : <ArrowUpRight />}
                  </button>
                </div>
              ))}
              {results.total > 20 && (
                <div className="finder-label">
                  显示前 20 项，收起面板可查看下方全部匹配
                </div>
              )}
              {current && !current.result && (
                <div className="finder-label">
                  搜索服务暂不可用，正在显示本页匹配
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
