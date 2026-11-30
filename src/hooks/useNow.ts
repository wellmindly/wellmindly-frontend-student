import { useEffect, useState } from "react";

/**
 * The current time in ms, refreshed every `intervalMs` and whenever the tab
 * becomes visible again (background tabs throttle timers).
 *
 * Calling Date.now() while rendering gives a value that only updates when
 * something else happens to re-render the component, so time-based UI such as
 * "upcoming" vs "past" or a Join button's window goes stale. Read the clock
 * through this hook instead.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);

  return now;
}
