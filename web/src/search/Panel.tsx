import { useEffect, useRef, type ReactNode } from "react";
import { ArrowUpRight, X } from "lucide-react";
import type { Item } from "../api/client";
import { Highlight } from "./Finder";
import type { Hit } from "./local";

export function Panel({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      className="search-panel"
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="line">
          <h2>{title}</h2>
          <button title="关闭" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}

export function Reader({
  item,
  hit,
  q,
  close,
  edit,
}: {
  item: Item;
  hit: Hit;
  q: string;
  close: () => void;
  edit: () => void;
}) {
  const doc = hit.document === undefined ? undefined : item.Docs[hit.document];
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    content.current?.querySelector("mark")?.scrollIntoView({ block: "center" });
  }, []);
  const links = doc ? [doc] : item.Links;
  return (
    <Panel title={doc?.Label ?? item.Name} close={close}>
      <small>
        {doc ? item.Name + " · " : ""}
        {hit.field}
      </small>
      <div className="reading" ref={content}>
        <Highlight
          text={
            doc?.Body ||
            (doc
              ? hit.snippet
              : [item.Description, item.Notes].filter(Boolean).join("\n\n") ||
                hit.snippet)
          }
          query={q}
        />
      </div>
      {links.map((link, n) => (
        <a key={n} href={link.URL} target="_blank" rel="noreferrer">
          {doc ? "打开原文" : link.Label}
          <ArrowUpRight />
        </a>
      ))}
      <button className="primary" onClick={edit}>
        编辑资源
      </button>
    </Panel>
  );
}
