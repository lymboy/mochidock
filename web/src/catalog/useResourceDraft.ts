import { useEffect, useRef, useState } from "react";
import { remote } from "../api/client";
import { demo, preview, type Item } from "../../store";

type Metadata = Pick<
  Item,
  "Name" | "Description" | "Logo" | "Notes" | "Tags" | "Group"
>;

// Some sites return a verification page with HTTP 200 instead of metadata.
const challengeTitle =
  /^(?:验证码|安全验证|人机验证|captcha|just a moment|verify you are human|attention required)(?:$|[\s_.…!！|｜:：-])/i;

function parseAddress(raw: string) {
  if (!/^https?:\/\//i.test(raw) || raw.includes("\\")) return;
  try {
    const url = new URL(raw);
    if (!url.hostname || url.username || url.password) return;
    url.hash = "";
    return url;
  } catch {
    return;
  }
}

function canPreview(url: URL) {
  // The backend also checks resolved addresses on every redirect.
  const host = url.hostname.replace(/\.$/, "");
  return (
    !url.port &&
    host.includes(".") &&
    !host.endsWith(".local") &&
    !host.endsWith(".localhost") &&
    !/^(?:127|10|0|169\.254|192\.168|172\.(?:1[6-9]|2\d|3[01]))\./.test(host) &&
    new TextEncoder().encode(url.href).length <= 4096
  );
}

export function useResourceDraft(initial: Item) {
  // An undefined value accepts suggestions. A deliberate edit, including
  // clearing a field, takes precedence for the rest of this edit session.
  const [draft, setDraft] = useState(() => ({
    ...initial,
    Name: initial.Name || undefined,
    Description: initial.Description || undefined,
    Logo: initial.Logo || undefined,
    Notes: initial.Notes || undefined,
    Group: initial.Group || undefined,
    Tags: initial.Tags.length ? initial.Tags : undefined,
  }));
  const [suggestion, suggest] = useState<Partial<Metadata>>({});
  const [status, report] = useState("");
  const [guideStatus, guideReport] = useState("");
  const pending = useRef<(() => void) | null>(null);
  const active = useRef<AbortController | null>(null);
  // Track edits synchronously while a preview request is in flight, including
  // intentional clears. Never spend an AI request on a field we cannot fill.
  const edited = useRef({
    Name: !!initial.Name,
    Description: !!initial.Description,
  });

  function cancel() {
    active.current?.abort();
    active.current = null;
    pending.current = null;
  }
  useEffect(() => cancel, []);

  function resolve(raw: string, immediate: boolean) {
    cancel();
    report("");
    guideReport("");
    suggest({});
    const url = parseAddress(raw);
    if (!url) return;
    // Keep immediate saves possible, including private and offline resources.
    suggest({ Name: url.hostname });
    if (demo || !canPreview(url)) return;
    const withGuide =
      !initial.Version &&
      !url.search &&
      url.protocol === "https:" &&
      (!edited.current.Name || !edited.current.Description);
    if (
      !withGuide &&
      draft.Name !== undefined &&
      draft.Description !== undefined &&
      draft.Logo !== undefined
    )
      return;

    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    const start = async () => {
      pending.current = null;
      clearTimeout(timer);
      if (signal.aborted) return;
      report("正在读取…");
      try {
        const data = await preview(url.href, signal, withGuide);
        if (signal.aborted) return;
        const blocked = data.Challenge || challengeTitle.test(data.Name);
        const name = blocked ? "" : data.Name.trim();
        const description = blocked ? "" : data.Description.trim();
        const fields = {
          Name: name || url.hostname,
          Description: description,
          Logo: data.Logo,
        };
        suggest(fields);
        const missing =
          (!name && !edited.current.Name) ||
          (!description && !edited.current.Description);
        if (!withGuide || !missing || !data.GuideTicket) {
          report(blocked ? "网站需要验证" : "");
          return;
        }
        report("");
        guideReport(
          blocked ? "未读到网页，AI 正在根据域名补全" : "AI 正在补全缺失的信息",
        );
        try {
          const guide = await remote.guide(data.GuideTicket, signal);
          if (signal.aborted) return;
          suggest({
            ...guide,
            Name: name || guide.Name || url.hostname,
            Description: description || guide.Description || "",
            Logo: fields.Logo,
          });
          guideReport(
            blocked
              ? "AI 根据域名生成，请核对后保存"
              : "AI 已补全空白项，请核对后保存",
          );
        } catch {
          if (!signal.aborted) guideReport("AI 暂未补全，可继续手动填写");
        }
      } catch {
        if (!signal.aborted) report("未获取到信息");
      }
    };
    const timer = window.setTimeout(start, 550);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    pending.current = start;
    if (immediate) void start();
  }

  function patch(change: Partial<Item>, immediate = false) {
    if (change.Name !== undefined) edited.current.Name = true;
    if (change.Description !== undefined) edited.current.Description = true;
    if (change.Links && change.Links[0].URL !== draft.Links[0].URL) {
      resolve(change.Links[0].URL, immediate);
    }
    setDraft((previous) => ({ ...previous, ...change }));
  }

  const item: Item = {
    ...draft,
    Name: draft.Name ?? suggestion.Name ?? "",
    Description: draft.Description ?? suggestion.Description ?? "",
    Logo: draft.Logo ?? suggestion.Logo ?? "",
    Group: draft.Group ?? suggestion.Group ?? "",
    Notes: draft.Notes ?? suggestion.Notes ?? "",
    Tags: draft.Tags ?? suggestion.Tags ?? [],
  };
  return { item, patch, status, guideStatus, flush: () => pending.current?.() };
}
