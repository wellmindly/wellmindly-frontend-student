/**
 * Dynamic-import loaders for the signed-in app, shared by `React.lazy` call
 * sites and the prefetchers below so both resolve to the same chunks.
 *
 * Prefetching only warms the browser's module cache. It never runs any code and
 * is skipped on Save-Data or very slow connections.
 */
export const loadDashboard = () => import("../pages/Dashboard");
export const loadTabs = {
  assessments: () => import("../components/dashboard/AssessmentsTab"),
  discover: () => import("../components/dashboard/DiscoverTab"),
  writemindly: () => import("../components/dashboard/WriteMindlyTab"),
  talkmindly: () => import("../components/dashboard/TalkMindlyTab"),
  booking: () => import("../components/booking/CounselorBookingView"),
};

type NetInfo = { saveData?: boolean; effectiveType?: string };

export function shouldPrefetch(): boolean {
  if (typeof navigator === "undefined") return false;
  const c = (navigator as Navigator & { connection?: NetInfo }).connection;
  if (c?.saveData) return false;
  if (c?.effectiveType === "slow-2g" || c?.effectiveType === "2g") return false;
  return true;
}

function whenIdle(fn: () => void) {
  const w = window as Window & { requestIdleCallback?: (cb: () => void) => void };
  if (w.requestIdleCallback) w.requestIdleCallback(fn);
  else window.setTimeout(fn, 200);
}

/** The tabs worth warming ahead of a tap. Keep this short. */
export const PREFETCH_TABS = [loadTabs.discover, loadTabs.writemindly];

let dashboardWarmed = false;
let tabsWarmed = false;

/** Fetch the dashboard shell. Call as soon as we know the student is heading there. */
export function prefetchDashboard() {
  if (dashboardWarmed || !shouldPrefetch()) return;
  dashboardWarmed = true;
  loadDashboard().catch(() => {
    dashboardWarmed = false; // allow a retry later; the real navigation reports failure
  });
}

/**
 * Warm only the two tabs students open most (Quizzes and AI Bot) once the
 * browser is idle. The rest load on first open: pulling all five cost about
 * 75 kB gzipped on a cold phone for tabs most visits never touch.
 */
export function prefetchTabs() {
  if (tabsWarmed || !shouldPrefetch()) return;
  tabsWarmed = true;
  whenIdle(() => {
    for (const load of PREFETCH_TABS) {
      load().catch(() => {});
    }
  });
}
