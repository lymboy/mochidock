import {
  useEffect,
  useLayoutEffect,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";

export function useResourcePopover(
  id: string,
  active: boolean,
  show: Dispatch<SetStateAction<string>>,
) {
  const card = useRef<HTMLElement>(null),
    panel = useRef<HTMLElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined),
    pinned = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  function dismiss() {
    cancel();
    pinned.current = false;
    show((current) => (current === id ? "" : current));
  }
  useEffect(() => () => cancel(), []);
  useLayoutEffect(() => {
    if (!active) {
      pinned.current = false;
      return;
    }
    const element = card.current!,
      popover = panel.current!;
    const position = () => {
      const box = element.getBoundingClientRect();
      const below = innerHeight - box.bottom - 20,
        above = box.top - 20;
      const top =
        below < Math.min(popover.scrollHeight + 2, 320) && above > below;
      const anchor = trigger.current!.getBoundingClientRect();
      const left = Math.max(
        12,
        Math.min(anchor.left - 18, innerWidth - popover.offsetWidth - 12),
      );
      popover.style.left = left - box.left - 1 + "px";
      popover.dataset.side = top ? "above" : "below";
      popover.style.maxHeight =
        Math.min(innerHeight - 32, Math.max(136, top ? above : below)) + "px";
    };
    const outside = (event: PointerEvent) => {
      if (!element.contains(event.target as Node)) dismiss();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (popover.contains(document.activeElement)) trigger.current?.focus();
        dismiss();
      }
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
    };
  }, [active, id, show]);
  return {
    card,
    panel,
    trigger,
    dismiss,
    enter() {
      cancel();
      if (!active)
        timer.current = window.setTimeout(() => {
          if (!document.querySelector("dialog[open]")) show(id);
        }, 240);
    },
    leave() {
      cancel();
      if (!pinned.current && !panel.current?.contains(document.activeElement))
        timer.current = window.setTimeout(dismiss, 180);
    },
    toggle() {
      cancel();
      if (active && pinned.current) {
        dismiss();
        return;
      }
      pinned.current = true;
      show(id);
    },
  };
}
