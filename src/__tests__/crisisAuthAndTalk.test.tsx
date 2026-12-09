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
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ loginSuccess: vi.fn(), user: null }) }));
vi.mock("../components/auth/GoogleAuthButtons", () => ({ GoogleAuthButtons: () => null }));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { LoginPage } from "../pages/Login";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
);

describe("auth pages show the helpline strip", () => {
  it.each(["login", "register"] as const)("/%s has a View helplines button", (mode) => {
    render(<MemoryRouter><LoginPage initialMode={mode} /></MemoryRouter>);
    expect(screen.getByText("Need help right now?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /view helplines/i })).toBeInTheDocument();
  });
});

describe("Talk crisis response closes the sheet and skips the generic alert", () => {
  beforeEach(() => vi.clearAllMocks());
  const profile = { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true };
  const rooms = [{ id: "r1", name: "Exam stress", description: "Late nights" }];
  const note = {
    id: "n1", roomId: "r1", nickname: "Kind Owl", avatar: "owl", content: "hello", status: "APPROVED",
    moderationReason: null, meTooCount: 0, createdAt: new Date().toISOString(), replies: [], reactions: [], isMine: false,
  };
  const crisis400 = {
    response: { status: 400, data: { isCrisis: true, reason: "You are not alone. Please reach out.", error: "Blocked" } },
  };

  function setup() {
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile") return Promise.resolve({ data: profile });
      if (url === "/talk/rooms") return Promise.resolve({ data: rooms });
      if (url.startsWith("/talk/rooms/r1/notes")) return Promise.resolve({ data: [note] });
      return Promise.resolve({ data: [] });
    });
  }

  it("note: 400 + isCrisis closes the note sheet, shows only the support modal", async () => {
    setup();
    post.mockRejectedValue(crisis400);
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByRole("button", { name: /write a note/i }));
    const box = await screen.findByRole("textbox");
    fireEvent.change(box, { target: { value: "I want to die" } });
    fireEvent.submit(box.closest("form")!);
    expect(await screen.findByText(/You are not alone/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("textbox")).not.toBeInTheDocument());
    expect(screen.queryByText("Failed to post note.")).not.toBeInTheDocument();
    // Typed text is kept: reopening the sheet restores it.
    fireEvent.click(screen.getByRole("button", { name: /write a note/i }));
    expect(((await screen.findByRole("textbox")) as HTMLTextAreaElement).value).toBe("I want to die");
  });

  it("reply: 400 + isCrisis closes the drawer, shows only the support modal", async () => {
    setup();
    post.mockRejectedValue(crisis400);
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByText("0 replies"));
    const input = await screen.findByPlaceholderText("Add a friendly reply...");
    fireEvent.change(input, { target: { value: "I want to die" } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByText(/You are not alone/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByPlaceholderText("Add a friendly reply...")).not.toBeInTheDocument());
    expect(screen.queryByText("Failed to post reply.")).not.toBeInTheDocument();
  });

  it("a non-crisis error still shows the generic alert and keeps the sheet open", async () => {
    setup();
    post.mockRejectedValue({ response: { status: 500, data: {} } });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByRole("button", { name: /write a note/i }));
    const box = await screen.findByRole("textbox");
    fireEvent.change(box, { target: { value: "hello there" } });
    fireEvent.submit(box.closest("form")!);
    expect(await screen.findByText("Failed to post note.")).toBeInTheDocument();
  });
});
