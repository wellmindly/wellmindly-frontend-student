import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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
import { TalkNoteBoard } from "../components/talk/TalkNoteBoard";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
);

const rooms = [{ id: "r1", name: "Exam stress", description: "Late nights and deadlines" }];

function mockGet(profile: unknown) {
  get.mockImplementation((url: string) => {
    if (url === "/talk/profile") return Promise.resolve({ data: profile });
    if (url === "/talk/rooms") return Promise.resolve({ data: rooms });
    return Promise.resolve({ data: [] });
  });
}

describe("TalkMindly onboarding", () => {
  beforeEach(() => vi.clearAllMocks());

  it("new student: one screen, accepts the rules and sets the identity in one request", async () => {
    mockGet({ talkNickname: null, talkAvatar: null, talkBio: null, talkTermsAccepted: false });
    post.mockResolvedValue({
      data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true },
    });
    render(<TalkMindlyTab />, { wrapper });

    expect(await screen.findByText("Before you join")).toBeInTheDocument();
    expect(screen.getByText("Read the full rules")).toBeInTheDocument();
    const nickname = screen.getByLabelText(/Your nickname/) as HTMLInputElement;
    expect(nickname.value.trim()).not.toBe(""); // a generated nickname is ready

    fireEvent.click(screen.getByRole("button", { name: "Fox" }));
    fireEvent.change(nickname, { target: { value: "Calm Fox" } });
    fireEvent.click(screen.getByRole("button", { name: "I understand" }));

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith("/talk/profile", {
      nickname: "Calm Fox",
      avatar: "fox",
      acceptTerms: true,
    });
    expect(await screen.findByText("Exam stress")).toBeInTheDocument();
  });

  it("someone with an identity who has not accepted the rules sends only the acceptance", async () => {
    mockGet({ talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: false });
    post.mockResolvedValue({
      data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true },
    });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "I understand" }));
    expect(screen.queryByLabelText(/Your nickname/)).not.toBeInTheDocument();
    await waitFor(() => expect(post).toHaveBeenCalledWith("/talk/profile", { acceptTerms: true }));
  });

  it("returning student lands on the room list with no onboarding and no post", async () => {
    mockGet({ talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true });
    render(<TalkMindlyTab />, { wrapper });
    expect(await screen.findByRole("button", { name: /Exam stress/ })).toBeInTheDocument();
    expect(screen.queryByText("Before you join")).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});

describe("TalkNoteBoard", () => {
  const noop = vi.fn();
  const base = {
    selectedRoom: { id: "r1", name: "Exams", description: "" },
    onBackToRooms: noop, sortOrder: "recent" as const, setSortOrder: noop,
    loadingNotes: false, onReact: noop, onSelectNote: noop, onOpenDropNote: noop,
    onRequestReportNote: noop, onRequestDeleteNote: noop, onRequestHideAuthorOfNote: noop,
  };

  it("an empty room has exactly one write action", () => {
    render(<TalkNoteBoard {...base} notes={[]} />);
    expect(screen.getAllByRole("button", { name: /write/i })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Write the first note" })).toBeInTheDocument();
  });

  it("reactions are labelled and show their counts", () => {
    const note = {
      id: "n1", isMine: false, nickname: "Owl", avatar: "owl", content: "Hard week", status: "APPROVED",
      moderationReason: null, meTooCount: 3, createdAt: new Date().toISOString(), replies: [],
      reactions: [
        { id: "a", isMine: true, type: "SUPPORT" },
        { id: "b", isMine: false, type: "SUPPORT" },
        { id: "c", isMine: false, type: "HUG" },
      ],
    };
    render(<TalkNoteBoard {...base} notes={[note]} />);
    expect(screen.getByRole("button", { name: "Me too, 3" })).toHaveTextContent("Me too3");
    const support = screen.getByRole("button", { name: "Support, 2" });
    expect(support).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Been there, 1" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Write a note" })).toBeInTheDocument();
  });
});

describe("TalkMindly crisis before profanity", () => {
  beforeEach(() => vi.clearAllMocks());
  const profile = { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true };
  const note = {
    id: "n1", roomId: "r1", nickname: "Kind Owl", avatar: "owl", content: "hello", status: "APPROVED",
    moderationReason: null, meTooCount: 0, createdAt: new Date().toISOString(), replies: [], reactions: [], isMine: false,
  };

  function setup() {
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile") return Promise.resolve({ data: profile });
      if (url === "/talk/rooms") return Promise.resolve({ data: rooms });
      if (url.startsWith("/talk/rooms/r1/notes")) return Promise.resolve({ data: [note] });
      return Promise.resolve({ data: [] });
    });
  }

  it("a note with a swear word and a crisis phrase reaches the API and shows the support modal", async () => {
    setup();
    post.mockResolvedValue({ data: { isCrisis: true, message: "You are not alone. Please reach out." } });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByRole("button", { name: /write a note/i }));
    const box = await screen.findByRole("textbox");
    fireEvent.change(box, { target: { value: "fuck this, I want to die" } });
    fireEvent.submit(box.closest("form")!);
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("/talk/rooms/r1/notes", { content: "fuck this, I want to die" }, expect.anything()),
    );
    expect(await screen.findByText(/You are not alone/)).toBeInTheDocument();
    expect(screen.queryByText("Please keep words friendly")).not.toBeInTheDocument();
  });

  it("a reply with a swear word and a crisis phrase reaches the API and shows the support modal", async () => {
    setup();
    post.mockResolvedValue({ data: { isCrisis: true, message: "You are not alone. Please reach out.", reply: null } });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByText("Reply"));
    const input = await screen.findByPlaceholderText("Add a friendly reply...");
    fireEvent.change(input, { target: { value: "shit, I want to kill myself" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("/talk/notes/n1/replies", { content: "shit, I want to kill myself" }, expect.anything()),
    );
    expect(await screen.findByText(/You are not alone/)).toBeInTheDocument();
  });
});
