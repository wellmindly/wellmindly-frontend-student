import { useEffect, useState } from "react";

/**
 * True once the element with `id` is within `rootMargin` of the viewport, or
 * after `fallbackMs`, whichever comes first. Latches: it never goes back to
 * false. Used to hold back below-the-fold network requests until they are
 * about to matter, so they do not compete with the first paint.
 *
 * Without IntersectionObserver (or if the element does not exist) it answers
 * true straight away, so the request is never skipped, only not deferred.
 */
export function useNearViewport(id: string, { rootMargin = "600px 0px", fallbackMs = 10_000 } = {}): boolean {
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (near) return;
    const el = document.getElementById(id);
    if (!el || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin },
    );
    io.observe(el);
    const timer = window.setTimeout(() => setNear(true), fallbackMs);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [id, rootMargin, fallbackMs, near]);

  return near;
}
