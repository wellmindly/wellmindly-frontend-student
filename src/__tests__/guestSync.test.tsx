import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, f: string) => f,
}));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", firstName: "Alice", email: "a@x.io" }, logout: vi.fn() }),
}));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { useDashboard } from "../hooks/useDashboard";
import { loadAll, saveAll, type SavedResult } from "../components/discover/types";
import {
  MAX_SYNC_TRIES,
  classifySyncError,
  isSyncDue,
  nextAttempt,
  syncBackoffMs,
} from "../lib/guestSync";

const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { response: { status } });

describe("guest sync helpers", () => {
  it("drops permanent client errors and retries everything else", () => {
    for (const s of [400, 404, 413, 422]) expect(classifySyncError(httpError(s))).toBe("drop");
    for (const s of [401, 403, 408, 429, 500, 502, 503]) expect(classifySyncError(httpError(s))).toBe("retry");
    expect(classifySyncError(new Error("Network Error"))).toBe("retry");
    expect(classifySyncError(undefined)).toBe("retry");
  });

  it("backs off 10 min, 20 min, 40 min, capped at a day", () => {
    expect(syncBackoffMs(1)).toBe(10 * 60_000);
    expect(syncBackoffMs(2)).toBe(20 * 60_000);
    expect(syncBackoffMs(3)).toBe(40 * 60_000);
    expect(syncBackoffMs(30)).toBe(24 * 60 * 60_000);
  });

  it("counts tries, sets a not-before time, and gives up at the limit", () => {
    const base: SavedResult = { t: 1, summary: "x" };
    expect(isSyncDue(base, 1000)).toBe(true);
    let r: SavedResult | null = base;
    for (let i = 1; i < MAX_SYNC_TRIES; i++) {
      r = nextAttempt(r!, 1000);
      expect(r?.syncTries).toBe(i);
      expect(isSyncDue(r!, 1000)).toBe(false);
      expect(isSyncDue(r!, 1000 + syncBackoffMs(i))).toBe(true);
    }
    expect(nextAttempt(r!, 1000)).toBeNull();
  });
});

describe("guest results sync on the dashboard", () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={["/dashboard"]}>
      <ToastProvider>{children}</ToastProvider>
    </MemoryRouter>
  );
  const get = api.get as unknown as ReturnType<typeof vi.fn>;
  const post = api.post as unknown as ReturnType<typeof vi.fn>;
  const submits = () => post.mock.calls.filter((c) => c[0] === "/quizzes/submit").length;
  const guest = (extra: Partial<SavedResult> = {}): SavedResult => ({
    t: 1700000000000,
    summary: "Curious",
    scores: { Curiosity: 80 },
    top: ["Curiosity"],
    ...extra,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    get.mockResolvedValue({ data: { checkin: null, checkins: [], timeline: [], latestResult: null } });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("drops a result the server rejects with 400 and does not send it again on the next load", async () => {
    saveAll({ strengths: [guest()] });
    post.mockRejectedValue(httpError(400));
    const first = renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(submits()).toBe(1));
    await waitFor(() => expect(loadAll().strengths).toBeUndefined());
    first.unmount();

    renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(submits()).toBe(1);
    expect(loadAll()).toEqual({});
  });

  it("keeps a result after a network error, with a try count and a later retry time, and waits before resending", async () => {
    saveAll({ strengths: [guest()] });
    post.mockRejectedValue(new Error("Network Error"));
    const before = Date.now();
    const first = renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(loadAll().strengths?.length).toBe(1));
    const kept = loadAll().strengths![0];
    expect(kept.syncTries).toBe(1);
    expect(kept.retryAt).toBeGreaterThanOrEqual(before + syncBackoffMs(1));
    expect(submits()).toBe(1);
    first.unmount();

    // Back on the dashboard straight away: still inside the back-off window.
    renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(submits()).toBe(1);
    expect(loadAll().strengths).toEqual([kept]);
  });

  it("keeps a result after a 5xx, and sends it once the back-off has passed", async () => {
    saveAll({ strengths: [guest({ syncTries: 1, retryAt: Date.now() - 1000 })] });
    post.mockRejectedValueOnce(httpError(503));
    renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(submits()).toBe(1));
    await waitFor(() => expect(loadAll().strengths?.[0]?.syncTries).toBe(2));
    expect(loadAll().strengths![0].retryAt).toBeGreaterThan(Date.now());
  });

  it("gives up after the last allowed try", async () => {
    saveAll({ strengths: [guest({ syncTries: MAX_SYNC_TRIES - 1, retryAt: Date.now() - 1000 })] });
    post.mockRejectedValue(httpError(500));
    renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(submits()).toBe(1));
    await waitFor(() => expect(loadAll().strengths).toBeUndefined());
  });

  it("removes a result once the server has it, and leaves a waiting one alone", async () => {
    const waiting = guest({ t: 2, syncTries: 1, retryAt: Date.now() + 3_600_000 });
    saveAll({ strengths: [guest({ t: 1 }), waiting] });
    post.mockResolvedValue({ data: { id: "r1", aiFeedback: null } });
    renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(submits()).toBe(1));
    await waitFor(() => expect(loadAll().strengths).toEqual([waiting]));
  });
});
