import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom";

// Stand-ins so a prefetch never pulls the real tab code into the test.
const loaded: string[] = [];
vi.mock("../components/dashboard/DiscoverTab", () => { loaded.push("discover"); return {}; });
vi.mock("../components/dashboard/WriteMindlyTab", () => { loaded.push("writemindly"); return {}; });
vi.mock("../components/dashboard/AssessmentsTab", () => { loaded.push("assessments"); return {}; });
vi.mock("../components/dashboard/TalkMindlyTab", () => { loaded.push("talkmindly"); return {}; });
vi.mock("../components/booking/CounselorBookingView", () => { loaded.push("booking"); return {}; });


const setConnection = (c: unknown) =>
  Object.defineProperty(navigator, "connection", { value: c, configurable: true });

async function freshPrefetch() {
  vi.resetModules();
  loaded.length = 0;
  return import("../lib/prefetch");
}

beforeEach(() => {
  // Run the idle callback at once.
  (window as unknown as { requestIdleCallback: (cb: () => void) => void }).requestIdleCallback = (cb) => cb();
});
afterEach(() => setConnection(undefined));

describe("prefetchTabs", () => {
  it("warms only Quizzes and AI Bot", async () => {
    setConnection({ effectiveType: "4g" });
    const m = await freshPrefetch();
    m.prefetchTabs();
    await new Promise((r) => setTimeout(r, 20));
    expect([...loaded].sort()).toEqual(["discover", "writemindly"]);
  });

  it.each([
    ["Save-Data", { saveData: true, effectiveType: "4g" }],
    ["2g", { effectiveType: "2g" }],
    ["slow-2g", { effectiveType: "slow-2g" }],
  ])("fetches nothing on %s", async (_n, conn) => {
    setConnection(conn);
    const m = await freshPrefetch();
    m.prefetchTabs();
    await new Promise((r) => setTimeout(r, 20));
    expect(loaded).toEqual([]);
  });
});
