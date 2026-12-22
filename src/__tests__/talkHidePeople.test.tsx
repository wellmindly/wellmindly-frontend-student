import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (e: { response?: { data?: { error?: string } } }, fallback: string) => e?.response?.data?.error || fallback,
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { HIDDEN_PERSON_TOAST, TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { UNHIDDEN_TOAST } from "../components/talk/HiddenPeopleSheet";

/* Blocking (App Store 1.2, Play UGC policy), in the product's words: "Hide notes
   from this person". Backend #99: POST /talk/blocks with a noteId or replyId,
   GET /talk/blocks, DELETE /talk/blocks/:id. Clients never see user ids. */

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;
const del = api.delete as unknown as ReturnType<typeof vi.fn>;

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <ToastProvider>{children}</ToastProvider>
  </MemoryRouter>
);

const reply = (id: string, nickname: string, over: Record<string, unknown> = {}) => ({
  id, isMine: false, nickname, avatar: "owl", content: `Reply ${id}`, status: "APPROVED", createdAt: "2026-01-01T00:00:00Z", ...over,
});
const mkNote = (id: string, nickname: string, over: Record<string, unknown> = {}) => ({
  id, isMine: false, nickname, avatar: "fox", content: `Note ${id}`, status: "APPROVED", moderationReason: null,
  meTooCount: 0, createdAt: "2026-01-01T00:00:00Z", replies: [], reactions: [], ...over,
});

const notes = [
  mkNote("n-fox", "Calm Fox", { replies: [reply("r-owl", "Kind Owl"), reply("r-fox", "Calm Fox"), reply("r-me", "Quiet Bear", { isMine: true })] }),
  mkNote("n-fox2", "Calm Fox"),
  mkNote("n-owl", "Kind Owl", { replies: [reply("r-owl2", "Kind Owl")] }),
  mkNote("n-me", "Quiet Bear", { isMine: true }),
];

const block = (nickname: string, id = "b1") => ({ id, nickname, avatar: "fox", createdAt: "2026-12-22T10:00:00.000Z" });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  get.mockImplementation((url: string) => {
    if (url === "/talk/profile")
      return Promise.resolve({ data: { talkNickname: "Quiet Bear", talkAvatar: "bear", talkBio: null, talkTermsAccepted: true } });
    if (url === "/talk/rooms") return Promise.resolve({ data: [{ id: "r1", name: "Exam stress", description: "" }] });
    if (url.startsWith("/talk/me/activity")) return Promise.resolve({ data: { items: [] } });
    if (url.includes("/notes")) return Promise.resolve({ data: notes });
    if (url === "/talk/blocks") return Promise.resolve({ data: { blocks: [block("Calm Fox", "b2"), block("Kind Owl", "b1")] } });
    return Promise.resolve({ data: [] });
  });
});

async function openRoom() {
  render(<TalkMindlyTab />, { wrapper });
  fireEvent.click(await screen.findByText("Exam stress"));
  await screen.findByText("Note n-fox");
}

async function confirmHide() {
  const confirm = await screen.findByRole("dialog", { name: "Hide notes from this person?" });
  expect(confirm).toHaveTextContent("You won't see their notes or replies. They won't be told.");
  expect(within(confirm).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  fireEvent.click(within(confirm).getByRole("button", { name: "Hide" }));
}

describe("Talk: hide notes from this person", () => {
  it("is offered on other people's notes only, as a 44 px target", async () => {
    await openRoom();
    const buttons = screen.getAllByRole("button", { name: "Hide notes from this person" });
    expect(buttons).toHaveLength(3); // n-fox, n-fox2, n-owl; not n-me
    for (const b of buttons) expect(b.className).toMatch(/\bh-11\b.*\bw-11\b/);
  });

  it("from a note: confirm, POST the noteId, all their notes and replies leave at once, toast", async () => {
    post.mockResolvedValue({ status: 201, data: { block: block("Calm Fox") } });
    await openRoom();
    fireEvent.click(screen.getAllByRole("button", { name: "Hide notes from this person" })[0]);
    await confirmHide();

    await waitFor(() => expect(post).toHaveBeenCalledWith("/talk/blocks", { noteId: "n-fox" }));
    await waitFor(() => expect(screen.queryByText("Note n-fox")).toBeNull());
    expect(screen.queryByText("Note n-fox2")).toBeNull();
    expect(screen.getByText("Note n-owl")).toBeInTheDocument();
    expect(screen.getByText("Note n-me")).toBeInTheDocument();
    expect(await screen.findByText(HIDDEN_PERSON_TOAST)).toBeInTheDocument();
  });

  it("from a reply: POST the replyId, their replies and notes go, the open thread stays", async () => {
    post.mockResolvedValue({ status: 200, data: { block: block("Kind Owl") } });
    await openRoom();
    fireEvent.click(screen.getByText("3 replies"));
    const drawer = await screen.findByRole("dialog", { name: "Replies" });
    const hideButtons = within(drawer).getAllByRole("button", { name: "Hide notes from this person" });
    expect(hideButtons).toHaveLength(2); // r-owl, r-fox; not your own r-me
    for (const b of hideButtons) expect(b.className).toMatch(/\bh-11\b.*\bw-11\b/);
    fireEvent.click(hideButtons[0]);
    await confirmHide();

    await waitFor(() => expect(post).toHaveBeenCalledWith("/talk/blocks", { replyId: "r-owl" }));
    const thread = await screen.findByRole("dialog", { name: "Replies" });
    await waitFor(() => expect(within(thread).queryByText("Reply r-owl")).toBeNull());
    expect(within(thread).getByText("Reply r-fox")).toBeInTheDocument();
    expect(within(thread).getByText("Reply r-me")).toBeInTheDocument();
    expect(screen.queryByText("Note n-owl")).toBeNull();
    expect(await screen.findByText(HIDDEN_PERSON_TOAST)).toBeInTheDocument();
  });

  it("matches on-screen posts by the clicked post's nickname, not the block's stored copy", async () => {
    // An older block keeps the nickname from when it was made; someone else may hold it now.
    post.mockResolvedValue({ status: 200, data: { block: block("Kind Owl") } });
    await openRoom();
    fireEvent.click(screen.getAllByRole("button", { name: "Hide notes from this person" })[0]); // n-fox, Calm Fox
    await confirmHide();
    await waitFor(() => expect(screen.queryByText("Note n-fox")).toBeNull());
    expect(screen.queryByText("Note n-fox2")).toBeNull();
    expect(screen.getByText("Note n-owl")).toBeInTheDocument();
  });

  it("hiding the author of the open note closes the thread", async () => {
    post.mockResolvedValue({ status: 201, data: { block: block("Calm Fox") } });
    await openRoom();
    fireEvent.click(screen.getByText("3 replies"));
    const drawer = await screen.findByRole("dialog", { name: "Replies" });
    fireEvent.click(within(drawer).getAllByRole("button", { name: "Hide notes from this person" })[1]); // r-fox
    await confirmHide();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Replies" })).toBeNull());
    expect(screen.queryByText("Note n-fox")).toBeNull();
  });

  it("shows the server's reason on failure and hides nothing", async () => {
    post.mockRejectedValue({ response: { status: 400, data: { error: "You can't block yourself." } } });
    await openRoom();
    fireEvent.click(screen.getAllByRole("button", { name: "Hide notes from this person" })[0]);
    await confirmHide();
    expect(await screen.findByText("You can't block yourself.")).toBeInTheDocument();
    expect(screen.getByText("Note n-fox")).toBeInTheDocument();
    expect(screen.queryByText(HIDDEN_PERSON_TOAST)).toBeNull();
  });

  it("Cancel sends nothing", async () => {
    await openRoom();
    fireEvent.click(screen.getAllByRole("button", { name: "Hide notes from this person" })[0]);
    const confirm = await screen.findByRole("dialog", { name: "Hide notes from this person?" });
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Hide notes from this person?" })).toBeNull());
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByText("Note n-fox")).toBeInTheDocument();
  });
});

describe("Talk: Hidden people", () => {
  async function openList() {
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "Hidden people" }));
    return screen.findByRole("dialog", { name: "Hidden people" });
  }

  it("lists who is hidden, newest first, each with a 44 px Unhide", async () => {
    const sheet = await openList();
    const rows = await within(sheet).findAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("Calm Fox"), expect.stringContaining("Kind Owl")]);
    const unhide = within(sheet).getByRole("button", { name: "Unhide Calm Fox" });
    expect(unhide.className).toMatch(/min-h-11/);
    expect(get).toHaveBeenCalledWith("/talk/blocks");
  });

  it("loads the list afresh each time it opens", async () => {
    const sheet = await openList();
    await within(sheet).findByText("Calm Fox");
    fireEvent.click(within(sheet).getByRole("button", { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Hidden people" })).toBeNull());
    get.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Hidden people" }));
    const again = await screen.findByRole("dialog", { name: "Hidden people" });
    await within(again).findByText("Calm Fox");
    expect(get).toHaveBeenCalledWith("/talk/blocks");
  });

  it("Unhide deletes the block, drops the row and says so", async () => {
    del.mockResolvedValue({ data: { success: true, removed: true } });
    const sheet = await openList();
    fireEvent.click(await within(sheet).findByRole("button", { name: "Unhide Calm Fox" }));
    await waitFor(() => expect(del).toHaveBeenCalledWith("/talk/blocks/b2"));
    await waitFor(() => expect(within(sheet).queryByText("Calm Fox")).toBeNull());
    expect(within(sheet).getByText("Kind Owl")).toBeInTheDocument();
    expect(await screen.findByText(UNHIDDEN_TOAST)).toBeInTheDocument();
  });

  it("a failed Unhide keeps the row and shows the error", async () => {
    del.mockRejectedValue({ response: { status: 500, data: {} } });
    const sheet = await openList();
    fireEvent.click(await within(sheet).findByRole("button", { name: "Unhide Calm Fox" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("We couldn't unhide them. Please try again.");
    expect(within(sheet).getByText("Calm Fox")).toBeInTheDocument();
  });

  it("says when nobody is hidden", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile")
        return Promise.resolve({ data: { talkNickname: "Quiet Bear", talkAvatar: "bear", talkBio: null, talkTermsAccepted: true } });
      if (url === "/talk/blocks") return Promise.resolve({ data: { blocks: [] } });
      return Promise.resolve({ data: url.startsWith("/talk/me/activity") ? { items: [] } : [] });
    });
    const sheet = await openList();
    expect(await within(sheet).findByText("You haven't hidden anyone")).toBeInTheDocument();
  });

  it("a failed load offers a retry", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile")
        return Promise.resolve({ data: { talkNickname: "Quiet Bear", talkAvatar: "bear", talkBio: null, talkTermsAccepted: true } });
      if (url === "/talk/blocks") return Promise.reject({ response: { status: 500, data: {} } });
      return Promise.resolve({ data: url.startsWith("/talk/me/activity") ? { items: [] } : [] });
    });
    const sheet = await openList();
    expect(await within(sheet).findByText("We couldn't load this list")).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: /try again|retry/i })).toBeInTheDocument();
  });
});
