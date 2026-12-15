import { useEffect, useLayoutEffect, useRef } from "react";
import { scrollToTop } from "../lib/a11y";

/** Frames to wait for the incoming tab to be tall enough (exit animation, lazy chunk, data). */
const MAX_RESTORE_FRAMES = 120;

/**
 * Each dashboard tab keeps its own scroll position. Leaving a tab remembers
 * where the window was; coming back puts it there again, instantly (the panel's
 * enter fade still runs). A tab not seen yet starts at the top, as before.
 *
 * The tab panels are keyed children of PresenceSwap, so the incoming panel can
 * mount a moment after activeTab changes (after the outgoing panel's exit
 * animation, or once a lazy tab has loaded). The restore waits for the panel
 * marked `data-tab-panel={tab}` to be the only one on the page, then keeps
 * trying until the page is tall enough. Any scroll input from the student
 * cancels it.
 */
export function useTabScrollMemory(activeTab: string) {
  const positions = useRef<Record<string, number>>({});
  const current = useRef(activeTab);
  const restoring = useRef(false);

  useEffect(() => {
    const onScroll = () => {
      if (!restoring.current) positions.current[current.current] = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Layout effect: the switch is recorded before the browser can fire the
  // scroll event caused by the page getting shorter, so that clamped value is
  // never saved against the tab being left.
  useLayoutEffect(() => {
    if (current.current === activeTab) return;
    current.current = activeTab;
    const target = positions.current[activeTab] ?? 0;
    if (target <= 0) {
      restoring.current = false;
      scrollToTop();
      return;
    }

    restoring.current = true;
    let frames = 0;
    let raf = 0;
    // `keep`: the restore finished, gave up, or the student took over, so this
    // is where the tab now is. A restore cut short by another tab switch keeps
    // the saved position instead: the window may be half-way through moving.
    const stop = (keep = true) => {
      if (!restoring.current) return;
      restoring.current = false;
      cancelAnimationFrame(raf);
      if (keep) positions.current[activeTab] = window.scrollY;
    };
    const stopOnInput = () => stop();
    const step = () => {
      const panels = document.querySelectorAll<HTMLElement>("[data-tab-panel]");
      const ready = panels.length === 1 && panels[0].dataset.tabPanel === activeTab;
      if (ready) {
        window.scrollTo({ top: target, left: 0, behavior: "instant" });
        if (Math.abs(window.scrollY - target) <= 1) return stop();
      }
      if (++frames >= MAX_RESTORE_FRAMES) return stop();
      raf = requestAnimationFrame(step);
    };
    const cancelOnInput = { passive: true } as const;
    window.addEventListener("wheel", stopOnInput, cancelOnInput);
    window.addEventListener("touchstart", stopOnInput, cancelOnInput);
    window.addEventListener("keydown", stopOnInput);
    raf = requestAnimationFrame(step);
    return () => {
      stop(false);
      window.removeEventListener("wheel", stopOnInput);
      window.removeEventListener("touchstart", stopOnInput);
      window.removeEventListener("keydown", stopOnInput);
    };
  }, [activeTab]);
}
