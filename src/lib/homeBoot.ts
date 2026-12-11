/* Client side of public/home-boot.js (see there and src/lib/homeHtml.ts). */

export const HOME_READY_EVENT = "wellmindly:home-ready";

/** Longest the app waits for home-boot.js before starting anyway. */
export const HOME_READY_MAX_WAIT_MS = 2000;

interface HomeBootWindow {
  __wmHomeBoot?: boolean;
  __wmHomeReady?: boolean;
}

/**
 * Run `start` now, or, on the prerendered home page (home.html) while
 * home-boot.js has not yet seen the hero painted, once it signals or after
 * HOME_READY_MAX_WAIT_MS. If home-boot.js did not run (failed to load), the
 * app starts at once: a missing helper must never keep the app down.
 */
export function whenHomeReady(start: () => void, win: Window = window, doc: Document = document): void {
  const w = win as Window & HomeBootWindow;
  const prerendered = doc.getElementById("root")?.querySelector("[data-prerendered]");
  if (!prerendered || !w.__wmHomeBoot || w.__wmHomeReady) {
    start();
    return;
  }
  let started = false;
  const once = () => {
    if (started) return;
    started = true;
    start();
  };
  win.addEventListener(HOME_READY_EVENT, once, { once: true });
  win.setTimeout(once, HOME_READY_MAX_WAIT_MS);
}
