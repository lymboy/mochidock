import { useCallback, useEffect, useRef, useState } from "react";

// Keep the entire index searchable while limiting card mounts during typing.
// A button remains available when intersection observation is unavailable.
export function useCardWindow(total: number, filter: string) {
  const batch = 60;
  const sentinel = useRef<HTMLButtonElement>(null);
  const [page, setPage] = useState({ filter, count: batch });
  const count = page.filter === filter ? page.count : batch;
  const next = useCallback(() => {
    setPage({ filter, count: count + batch });
  }, [filter, count]);

  useEffect(() => {
    if (filter !== page.filter) setPage({ filter, count: batch });
    if (!sentinel.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) next();
      },
      { rootMargin: "500px" },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [filter, page.filter, next, total]);

  return { count, next, sentinel };
}
