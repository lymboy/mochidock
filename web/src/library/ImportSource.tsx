import { useEffect, useState } from "react";
import { ChevronRight, FileUp, Globe2, RefreshCw } from "lucide-react";
import { chromiumBookmarks, parse, type Source } from "./transfer";

type Profile = { ID: string; Browser: string; Profile: string };

declare global {
  interface Window {
    mochiBookmarks?: {
      (): Promise<Profile[]>;
      (id: string): Promise<unknown>;
    };
  }
}

type Props = {
  pending: boolean;
  selected?: string;
  choose: (name: string, read: () => Promise<Source>) => void;
  reset: () => void;
};

function LocalProfiles({ choose, pending }: Pick<Props, "choose" | "pending">) {
  const [profiles, setProfiles] = useState<Profile[]>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const native = window.mochiBookmarks;
  useEffect(() => {
    if (!native) return;
    let active = true;
    native().then(
      (result) => {
        if (active) setProfiles(result);
      },
      () => {
        if (active) setError("未能完成检测，可重新检测或选择文件");
      },
    );
    return () => {
      active = false;
    };
  }, [native, attempt]);
  if (!native) return null;
  const scanning = !profiles && !error;
  return (
    <div role="group" className="local-profiles" aria-label="本机浏览器">
      <div className="line">
        <strong>从本机浏览器导入</strong>
        <button
          type="button"
          title="重新检测"
          disabled={pending || scanning}
          onClick={() => {
            setProfiles(undefined);
            setError("");
            setAttempt((n) => n + 1);
          }}
        >
          <RefreshCw />
        </button>
      </div>
      <small role="status">
        {error ||
          (scanning
            ? "正在检测本机书签…"
            : profiles?.length
              ? "点击一份资料预览书签。不会读取密码、Cookie 或浏览历史。"
              : "没有找到可用的书签文件。也可以从浏览器导出 HTML 后拖到下方。")}
      </small>
      {!!profiles?.length && (
        <div className="profile-list">
          {profiles.map((p) => (
            <button
              key={p.ID}
              type="button"
              disabled={pending}
              onClick={() =>
                choose(p.Browser + " · " + p.Profile, async () =>
                  chromiumBookmarks(await native(p.ID)),
                )
              }
            >
              <Globe2 aria-hidden="true" />
              <strong>{p.Browser}</strong>
              <span>{p.Profile}</span>
              <ChevronRight aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ImportSource({ selected, pending, choose, reset }: Props) {
  const [over, hover] = useState(false);
  function readFile(f: File) {
    choose(f.name, async () => {
      if (f.size > 32 * 1024 * 1024) throw Error("文件超过 32 MiB");
      return parse(await f.text());
    });
  }
  return (
    <>
      {selected ? (
        <div className="line chosen-source">
          <strong>{selected}</strong>
          <button type="button" disabled={pending} onClick={reset}>
            更换来源
          </button>
        </div>
      ) : (
        <LocalProfiles pending={pending} choose={choose} />
      )}
      <label
        className="book-file"
        hidden={!!selected}
        data-over={over}
        onDragOver={(e) => {
          e.preventDefault();
          if (!pending) hover(true);
        }}
        onDragLeave={() => hover(false)}
        onDrop={(e) => {
          e.preventDefault();
          hover(false);
          if (pending) return;
          const files = e.dataTransfer.files;
          if (files.length !== 1) {
            choose("", async () => {
              throw Error("请一次拖入一个书签文件");
            });
          } else readFile(files[0]);
        }}
      >
        <FileUp />
        <strong>{over ? "松开即可预览" : "选择文件或拖到这里"}</strong>
        <small>书签 HTML · 浏览器 Bookmarks · 麻薯屋 JSON</small>
        <input
          type="file"
          disabled={pending}
          aria-label="选择导入文件"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) readFile(file);
          }}
        />
      </label>
      {pending && (
        <small role="status">
          {selected ? "正在导入…" : "正在读取并整理书签…"}
        </small>
      )}
      {!selected && !window.mochiBookmarks && (
        <small>
          在浏览器书签管理器中导出
          HTML，或直接选择已有文件。桌面独立窗口还可以自动发现本机书签。
        </small>
      )}
      {!selected && <small>文件在本机解析，确认后才会写入当前资源库。</small>}
    </>
  );
}
