import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, renderHook, act, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { useTalkActivity, MIN_RECHECK_MS } from "../hooks/useTalkActivity";
import { loadSeen, parseActivity, unseenItems, withNoteSeen } from "../lib/talkActivity";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
);

const item = (over = {}) => ({
  noteId: "n1", roomId: "r1", roomName: "Exam stress", notePreview: "Finals are eating me",
  newReplies: 2, lastReplyAt: "2026-03-02T10:00:00.000Z", ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});
afterEach(() => { vi.useRealTimers(); cleanup(); });

describe("talkActivity storage helpers", () => {
  it("first use sets a baseline of now and persists it per user", () => {
    const now = new Date("2026-03-01T00:00:00Z");
    expect(loadSeen("u1", now)).toEqual({ since: now.toISOString(), notes: {} });
    expect(loadSeen("u1", new Date("2030-01-01")).since).toBe(now.toISOString());
    expect(loadSeen("u2", new Date("2027-01-01")).since).toBe("2027-01-01T00:00:00.000Z");
  });

  it("survives corrupt storage", () => {
    localStorage.setItem("wm.talkSeen.u1", "{nope");
    expect(loadSeen("u1").notes).toEqual({});
  });

  it("a note is unseen only while its newest reply is later than when it was opened", () => {
    const base = { since: "2026-03-01T00:00:00.000Z", notes: {} };
    expect(unseenItems([item()], base)).toHaveLength(1);
    const seen = withNoteSeen(base, "n1", "2026-03-02T10:00:00.000Z");
    expect(unseenItems([item()], seen)).toHaveLength(0);
    expect(unseenItems([item({ lastReplyAt: "2026-03-03T00:00:00.000Z" })], seen)).toHaveLength(1);
  });

  it("never moves a seen time backwards", () => {
    const s = withNoteSeen({ since: "x", notes: {} }, "n1", "2026-03-05T00:00:00.000Z");
    expect(withNoteSeen(s, "n1", "2026-03-01T00:00:00.000Z").notes.n1).toBe("2026-03-05T00:00:00.000Z");
  });

  it("ignores malformed rows", () => {
    expect(parseActivity({ items: [item(), { noteId: 1 }, null, "x"] })).toHaveLength(1);
    expect(parseActivity(undefined)).toEqual([]);
    expect(parseActivity({ items: "no" })).toEqual([]);
  });
});

describe("useTalkActivity", () => {
  it("asks once on load, with the stored baseline, and reports unseen notes", async () => {
    get.mockResolvedValue({ data: { items: [item()], total: 2 } });
    const { result } = renderHook(() => useTalkActivity("u1"));
    await waitFor(() => expect(result.current.hasNew).toBe(true));
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0][0]).toBe("/talk/me/activity");
    expect(get.mock.calls[0][1].params.since).toBe(loadSeen("u1").since);
  });

  it("markSeen clears it and keeps it cleared across a reload", async () => {
    get.mockResolvedValue({ data: { items: [item()], total: 2 } });
    const first = renderHook(() => useTalkActivity("u1"));
    await waitFor(() => expect(first.result.current.hasNew).toBe(true));
    act(() => first.result.current.markSeen("n1", "2026-03-02T10:00:00.000Z"));
    expect(first.result.current.hasNew).toBe(false);
    first.unmount();

    const second = renderHook(() => useTalkActivity("u1"));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(second.result.current.hasNew).toBe(false);
  });

  it("an old backend (404) means no dot, no error and no further requests", async () => {
    get.mockRejectedValue({ response: { status: 404 } });
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useTalkActivity("u1"));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    expect(result.current.hasNew).toBe(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await act(async () => {});
    expect(get).toHaveBeenCalledTimes(1);
    expect(err).not.toHaveBeenCalled();
  });

  it("other failures are silent and keep the previous state", async () => {
    get.mockResolvedValueOnce({ data: { items: [item()] } });
    const { result } = renderHook(() => useTalkActivity("u1"));
    await waitFor(() => expect(result.current.hasNew).toBe(true));
    get.mockRejectedValue({ response: { status: 500 } });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + MIN_RECHECK_MS + 1000);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(get).toHaveBeenCalledTimes(2);
    expect(result.current.hasNew).toBe(true);
  });

  it("re-checks on focus no more than every two minutes, and never while hidden", async () => {
    get.mockResolvedValue({ data: { items: [] } });
    renderHook(() => useTalkActivity("u1"));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    expect(get).toHaveBeenCalledTimes(1); // too soon

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + MIN_RECHECK_MS + 1000);
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(get).toHaveBeenCalledTimes(1); // hidden

    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("does nothing without a user", () => {
    renderHook(() => useTalkActivity(undefined));
    expect(get).not.toHaveBeenCalled();
  });
});

describe("TalkMindlyTab: New replies on your notes", () => {
  const profile = { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true };
  const rooms = [{ id: "r1", name: "Exam stress", description: "Late nights" }];
  const note = {
    id: "n1", isMine: true, nickname: "Calm Fox", avatar: "fox", content: "Finals are eating me",
    status: "APPROVED", moderationReason: null, meTooCount: 0, createdAt: "2026-03-01T00:00:00.000Z",
    reactions: [],
    replies: [
      { id: "rp1", isMine: false, nickname: "Soft Panda", avatar: "panda", content: "Same here, you are not alone",
        status: "APPROVED", moderationReason: null, createdAt: "2026-03-02T10:00:00.000Z" },
    ],
  };
  beforeEach(() => {
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile") return Promise.resolve({ data: profile });
      if (url === "/talk/rooms") return Promise.resolve({ data: rooms });
      if (url.startsWith("/talk/rooms/r1/notes")) return Promise.resolve({ data: [note] });
      return Promise.resolve({ data: [] });
    });
  });

  it("shows no row when there is nothing new", async () => {
    render(<TalkMindlyTab activity={{ items: [], hasNew: false, markSeen: vi.fn() }} />, { wrapper });
    await screen.findByRole("button", { name: /Exam stress/ });
    expect(screen.queryByText("New replies on your notes")).not.toBeInTheDocument();
  });

  it("lists the note, opens its replies on tap, and marks it seen at the newest reply's time", async () => {
    const markSeen = vi.fn();
    render(<TalkMindlyTab activity={{ items: [item()], hasNew: true, markSeen }} />, { wrapper });
    expect(await screen.findByText("New replies on your notes")).toBeInTheDocument();
    // Row text carries no count and no replier.
    expect(screen.getByRole("button", { name: /Someone replied · Exam stress/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Finals are eating me/ }));
    expect(await screen.findByText("Same here, you are not alone")).toBeInTheDocument();
    expect(markSeen).toHaveBeenCalledWith("n1", "2026-03-02T10:00:00.000Z");
    expect(get).toHaveBeenCalledWith(expect.stringContaining("/talk/rooms/r1/notes?sort=recent&limit=100"));
  });

  it("opening one's own note from the board also marks it seen; other people's notes do not", async () => {
    const markSeen = vi.fn();
    render(<TalkMindlyTab activity={{ items: [], hasNew: false, markSeen }} />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: /Exam stress/ }));
    fireEvent.click(await screen.findByRole("button", { name: /1 repl|repl/i }));
    await screen.findByText("Same here, you are not alone");
    expect(markSeen).toHaveBeenCalledWith("n1", "2026-03-02T10:00:00.000Z");
  });

  it("also shows on the board when the room was reopened for them, and opens the note in place", async () => {
    sessionStorage.setItem("talkmindlyRoom.v1", "r1");
    const markSeen = vi.fn();
    render(<TalkMindlyTab activity={{ items: [item()], hasNew: true, markSeen }} />, { wrapper });
    expect(await screen.findByText("New replies on your notes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Someone replied · Exam stress/ }));
    expect(await screen.findByText("Same here, you are not alone")).toBeInTheDocument();
    expect(markSeen).toHaveBeenCalledWith("n1", "2026-03-02T10:00:00.000Z");
  });

  it("without the activity prop (old callers) nothing changes", async () => {
    render(<TalkMindlyTab />, { wrapper });
    expect(await screen.findByRole("button", { name: /Exam stress/ })).toBeInTheDocument();
  });
});
