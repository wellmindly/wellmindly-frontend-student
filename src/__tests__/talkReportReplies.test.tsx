import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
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
import { REPORTED_REPLY_HIDDEN, TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";

/* Every piece of peer content can be reported (Play and App Store policy):
   replies get the same Report flow as notes - a confirm, then the report, and
   the notice only once the server says the reply is hidden. */

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <ToastProvider>{children}</ToastProvider>
  </MemoryRouter>
);

const reply = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  isMine: false,
  nickname: "Kind Owl",
  avatar: "owl",
  content: `Reply ${id}`,
  status: "APPROVED",
  createdAt: "2026-01-01T00:00:00Z",
  ...over,
});

const note = {
  id: "n1",
  isMine: false,
  nickname: "Calm Fox",
  avatar: "fox",
  content: "A note",
  status: "APPROVED",
  moderationReason: null,
  meTooCount: 0,
  createdAt: "2026-01-01T00:00:00Z",
  replies: [reply("r-other"), reply("r-mine", { isMine: true, content: "My reply" }), reply("r-flagged", { status: "FLAGGED", isMine: true, content: "Flagged reply" })],
  reactions: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  get.mockImplementation((url: string) => {
    if (url === "/talk/profile")
      return Promise.resolve({ data: { talkNickname: "Quiet Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true } });
    if (url === "/talk/rooms") return Promise.resolve({ data: [{ id: "r1", name: "Exam stress", description: "" }] });
    if (url.startsWith("/talk/me/activity")) return Promise.resolve({ data: { items: [] } });
    if (url.includes("/notes")) return Promise.resolve({ data: [note] });
    return Promise.resolve({ data: [] });
  });
});

async function openReplies() {
  render(<TalkMindlyTab />, { wrapper });
  fireEvent.click(await screen.findByText("Exam stress"));
  fireEvent.click(await screen.findByText("3 replies"));
  return screen.findByRole("dialog", { name: "Replies" });
}

async function reportOther(drawer: HTMLElement) {
  fireEvent.click(within(drawer).getByRole("button", { name: "Report this reply" }));
  const confirm = await screen.findByRole("dialog", { name: "Report this reply?" });
  expect(confirm).toHaveTextContent("Report this peer reply for safety or toxicity review?");
  fireEvent.click(within(confirm).getByRole("button", { name: "Report it" }));
  await waitFor(() => expect(post).toHaveBeenCalledWith("/talk/replies/r-other/report"));
}

describe("reporting a reply", () => {
  it("offers Report only on someone else's reply that is not already flagged", async () => {
    const drawer = await openReplies();
    expect(within(drawer).getAllByRole("button", { name: "Report this reply" })).toHaveLength(1);
    // Your own reply keeps Delete; the flagged one is already with the team.
    expect(within(drawer).getAllByRole("button", { name: "Delete your reply" })).toHaveLength(2);
  });

  it("asks first, reports, then hides the reply and says so once the server confirms", async () => {
    post.mockResolvedValue({ data: { success: true, hiddenForYou: true } });
    const drawer = await openReplies();
    await reportOther(drawer);
    expect(await screen.findByText(REPORTED_REPLY_HIDDEN)).toBeInTheDocument();
    expect(REPORTED_REPLY_HIDDEN).toBe("Thanks. We've hidden this reply for you while a moderator looks at it.");
    await waitFor(() => expect(within(drawer).queryByText("Reply r-other")).toBeNull());
    expect(within(drawer).getByText("My reply")).toBeInTheDocument();
  });

  it("says nothing and keeps the reply when the server does not confirm", async () => {
    post.mockResolvedValue({ data: { success: true } });
    const drawer = await openReplies();
    await reportOther(drawer);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(REPORTED_REPLY_HIDDEN)).toBeNull();
    expect(within(drawer).getByText("Reply r-other")).toBeInTheDocument();
  });

  it("shows an error, not the notice, when the report fails", async () => {
    post.mockRejectedValue(new Error("offline"));
    const drawer = await openReplies();
    await reportOther(drawer);
    expect(await screen.findByText("We couldn't send that report. Please try again.")).toBeInTheDocument();
    expect(screen.queryByText(REPORTED_REPLY_HIDDEN)).toBeNull();
  });

  it("cancel sends nothing", async () => {
    const drawer = await openReplies();
    fireEvent.click(within(drawer).getByRole("button", { name: "Report this reply" }));
    const confirm = await screen.findByRole("dialog", { name: "Report this reply?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await new Promise((r) => setTimeout(r, 50));
    expect(post).not.toHaveBeenCalled();
  });
});
