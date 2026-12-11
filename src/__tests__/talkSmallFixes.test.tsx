import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

import api from "../services/api";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { ToastProvider } from "../components/ui";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { MessageList } from "../components/writemindly/MessageList";
import { forgetAllSeen } from "../lib/talkActivity";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <ToastProvider>{children}</ToastProvider>
  </MemoryRouter>
);

const mkNote = (i: number, over: Record<string, unknown> = {}) => ({
  id: `n${i}`,
  isMine: false,
  nickname: "Calm Fox",
  avatar: "fox",
  content: `Note number ${i}`,
  status: "APPROVED",
  moderationReason: null,
  meTooCount: 0,
  createdAt: "2026-01-01T00:00:00Z",
  replies: [],
  reactions: [],
  ...over,
});

const rooms = [{ id: "r1", name: "Exam stress", description: "Late nights" }];

function setupApi(notesFor: (url: string) => unknown[]) {
  get.mockImplementation((url: string) => {
    if (url === "/talk/profile")
      return Promise.resolve({ data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true } });
    if (url === "/talk/rooms") return Promise.resolve({ data: rooms });
    if (url.startsWith("/talk/me/activity")) return Promise.resolve({ data: { items: [] } });
    if (url.includes("/notes")) return Promise.resolve({ data: notesFor(url) });
    return Promise.resolve({ data: [] });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("talk seen markers are cleared on sign-out", () => {
  it("forgetAllSeen removes every user's marker and leaves other keys", () => {
    localStorage.setItem("wm.talkSeen.u1", "{}");
    localStorage.setItem("wm.talkSeen.u2", "{}");
    localStorage.setItem("other", "keep");
    forgetAllSeen();
    expect(localStorage.getItem("wm.talkSeen.u1")).toBeNull();
    expect(localStorage.getItem("wm.talkSeen.u2")).toBeNull();
    expect(localStorage.getItem("other")).toBe("keep");
  });

  it("logout clears it", () => {
    localStorage.setItem("wm.talkSeen.u1", "{}");
    let out: () => void = () => {};
    const Grab = () => {
      out = useAuth().logout;
      return null;
    };
    render(
      <AuthProvider>
        <Grab />
      </AuthProvider>,
    );
    act(() => out());
    expect(localStorage.getItem("wm.talkSeen.u1")).toBeNull();
  });
});

describe("Talk reactions", () => {
  it("ignores taps while a request is in flight and keeps the count in line with the server", async () => {
    setupApi(() => [mkNote(1)]);
    let resolve!: (v: unknown) => void;
    post.mockImplementation(() => new Promise((r) => (resolve = r)));
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    const btn = await screen.findByRole("button", { name: /^Me too/ });
    fireEvent.click(btn);
    fireEvent.click(btn);
    fireEvent.click(btn);
    expect(post).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("button", { name: "Me too, 1" })).toBeInTheDocument();
    await act(async () => resolve({ data: { status: "added" } }));
    expect(screen.getByRole("button", { name: "Me too, 1" })).toBeInTheDocument();
    // After it lands, the next tap goes through (and removes it).
    post.mockResolvedValueOnce({ data: { status: "removed" } });
    fireEvent.click(screen.getByRole("button", { name: "Me too, 1" }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("button", { name: "Me too" })).toBeInTheDocument();
  });

  it("flips back into line when the server says the opposite of the guess", async () => {
    setupApi(() => [mkNote(1)]);
    // Server says "removed": it already held this reaction, so ours was a removal.
    post.mockResolvedValue({ data: { status: "removed" } });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByRole("button", { name: /^Me too/ }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(await screen.findByRole("button", { name: "Me too" })).toBeInTheDocument();
  });
});

describe("Talk older notes", () => {
  it("shows the button after a full page and appends the next page", async () => {
    const page1 = Array.from({ length: 30 }, (_, i) => mkNote(i));
    const page2 = [mkNote(30), mkNote(31)];
    setupApi((url) => (url.includes("page=2") ? page2 : page1));
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByRole("button", { name: "Show older notes" }));
    expect(await screen.findByText("Note number 31")).toBeInTheDocument();
    expect(screen.getByText("Note number 0")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(expect.stringContaining("page=2"));
    expect(screen.queryByRole("button", { name: "Show older notes" })).toBeNull();
  });

  it("does not offer it when the first page is short", async () => {
    setupApi(() => [mkNote(1), mkNote(2)]);
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    await screen.findByText("Note number 1");
    expect(screen.queryByRole("button", { name: "Show older notes" })).toBeNull();
  });
});

describe("AI Bot copy", () => {
  const msgs = [
    { id: "1", sender: "user" as const, text: "hi", timestamp: new Date() },
    { id: "2", sender: "model" as const, text: "I'm here.", timestamp: new Date() },
  ];
  const list = () => (
    <MessageList messages={msgs} isLoading={false} returning={false} onStarter={() => {}} onRetry={() => {}} />
  );

  it("copies a bot message and confirms", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(list(), { wrapper });
    expect(screen.getAllByRole("button", { name: "Copy this reply" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Copy this reply" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("I'm here."));
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });

  it("says so when the clipboard is refused, and works without a toast provider", async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("no")) } });
    render(list(), { wrapper });
    fireEvent.click(screen.getByRole("button", { name: "Copy this reply" }));
    expect(await screen.findByText(/couldn't copy that/i)).toBeInTheDocument();
    render(list());
  });
});

describe("Continue on the room list", () => {
  it("pins the room the student just left", async () => {
    setupApi(() => [mkNote(1)]);
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    expect(await screen.findByText("Note number 1")).toBeInTheDocument();
    expect(screen.queryByText("Continue")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to rooms" }));
    expect(await screen.findByText("Continue")).toBeInTheDocument();
  });
});
