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
import { REPORTED_NOTE_HIDDEN, TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { TalkOnboardingScreen } from "../components/talk/TalkOnboarding";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <ToastProvider>{children}</ToastProvider>
  </MemoryRouter>
);

const note = {
  id: "n1",
  isMine: false,
  nickname: "Calm Fox",
  avatar: "fox",
  content: "Someone else's note",
  status: "APPROVED",
  moderationReason: null,
  meTooCount: 0,
  createdAt: "2026-01-01T00:00:00Z",
  replies: [],
  reactions: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  get.mockImplementation((url: string) => {
    if (url === "/talk/profile")
      return Promise.resolve({ data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true } });
    if (url === "/talk/rooms") return Promise.resolve({ data: [{ id: "r1", name: "Exam stress", description: "" }] });
    if (url.startsWith("/talk/me/activity")) return Promise.resolve({ data: { items: [] } });
    if (url.includes("/notes")) return Promise.resolve({ data: [note] });
    return Promise.resolve({ data: [] });
  });
});

async function report() {
  render(<TalkMindlyTab />, { wrapper });
  fireEvent.click(await screen.findByText("Exam stress"));
  fireEvent.click(await screen.findByRole("button", { name: "Report this note" }));
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Report it" }));
  await waitFor(() => expect(post).toHaveBeenCalledWith("/talk/notes/n1/report"));
}

describe("Talk report notice", () => {
  it("says what happened once the server hides the note for the reporter", async () => {
    post.mockResolvedValue({ data: { hiddenForYou: true } });
    await report();
    expect(await screen.findByText("Thanks. We've hidden this note for you while a moderator looks at it.")).toBeInTheDocument();
    expect(REPORTED_NOTE_HIDDEN).toBe("Thanks. We've hidden this note for you while a moderator looks at it.");
    await waitFor(() => expect(screen.queryByText("Someone else's note")).toBeNull());
  });

  it("does not claim the note was hidden when the server did not hide it", async () => {
    post.mockResolvedValue({ data: {} });
    await report();
    // Let the report's response land before checking nothing was said.
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(REPORTED_NOTE_HIDDEN)).toBeNull();
  });

  it("the rules no longer say a reported note comes down for everyone", () => {
    render(
      <TalkOnboardingScreen
        needsIdentity={false}
        avatarInput="fox"
        setAvatarInput={() => {}}
        nicknameInput="Calm Fox"
        setNicknameInput={() => {}}
        profileError=""
        savingProfile={false}
        onSubmit={(e) => e.preventDefault()}
        onRollRandomIdentity={() => {}}
      />,
      { wrapper },
    );
    expect(screen.queryByText(/Reported notes come down while we look/)).toBeNull();
    expect(screen.queryByText(/disappears from the board/)).toBeNull();
    expect(screen.getByText(/A note you report is hidden for you while a moderator looks at it\./)).toBeInTheDocument();
  });
});
