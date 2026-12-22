import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { BookOpen, Home, MessageCircle, Moon, Users } from "lucide-react";
import { TalkRoomList, roomLook } from "../components/talk/TalkRoomList";
import { TalkNoteBoard } from "../components/talk/TalkNoteBoard";
import { RepliesDrawer } from "../components/talk/RepliesDrawer";
import { DropNoteSheet } from "../components/talk/DropNoteSheet";
import { forgetRoom, leaveRoom, recallLastRoom, recallRoom, rememberRoom } from "../components/talk/roomMemory";
import { MessageList } from "../components/writemindly/MessageList";
import { ConsentScreen } from "../components/writemindly/ConsentScreen";
import type { TalkNote, TalkProfile } from "../components/talk/types";

const noop = () => {};
const profile: TalkProfile = { talkNickname: "Steady Panda", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true };
const note = (over: Partial<TalkNote> = {}): TalkNote => ({
  id: "n1",
  isMine: false,
  nickname: "Calm Fox",
  avatar: "fox",
  content: "Finals week",
  status: "APPROVED",
  moderationReason: null,
  meTooCount: 0,
  createdAt: new Date().toISOString(),
  replies: [],
  reactions: [],
  ...over,
});
const rooms = [
  { id: "r1", name: "Exam stress", description: "Deadlines, finals and the 2am panic before a hand-in." },
  { id: "r2", name: "Homesick", description: "Missing people" },
  { id: "r3", name: "Friendships", description: "" },
  { id: "r4", name: "Sleep", description: "" },
  { id: "r5", name: "Open chat", description: "" },
];

beforeEach(() => sessionStorage.clear());

describe("room list", () => {
  it("gives each room its own icon, with a fallback", () => {
    expect(roomLook("Exam stress").icon).toBe(BookOpen);
    expect(roomLook("Homesick").icon).toBe(Home);
    expect(roomLook("Friendships").icon).toBe(Users);
    expect(roomLook("Sleep").icon).toBe(Moon);
    expect(roomLook("Open chat").icon).toBe(MessageCircle);
  });

  it("pins the last room first as Continue and lets descriptions wrap to two lines", () => {
    render(<TalkRoomList profile={profile} rooms={rooms} loadingRooms={false} onSelectRoom={noop} lastRoomId="r4" />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent(/^Continue\s*Sleep/);
    expect(screen.getAllByText("Continue")).toHaveLength(1);
    expect(screen.getByText(/2am panic/)).toHaveClass("line-clamp-2");
  });

  it("shows no Continue when the last room is gone or unknown", () => {
    render(<TalkRoomList profile={profile} rooms={rooms} loadingRooms={false} onSelectRoom={noop} lastRoomId="gone" />);
    expect(screen.queryByText("Continue")).toBeNull();
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Exam stress");
  });

  it("back to rooms keeps the last room; sign-out forgets it", () => {
    rememberRoom("r2", "Homesick");
    leaveRoom();
    expect(recallRoom()).toBeNull();
    expect(recallLastRoom()).toBe("r2");
    forgetRoom();
    expect(recallLastRoom()).toBeNull();
  });
});

describe("note cards", () => {
  const board = (notes: TalkNote[]) =>
    render(
      <TalkNoteBoard
        selectedRoom={rooms[0]}
        onBackToRooms={noop}
        sortOrder="recent"
        setSortOrder={noop}
        loadingNotes={false}
        notes={notes}
        onReact={noop}
        onSelectNote={noop}
        onOpenDropNote={noop}
        onRequestReportNote={noop}
        onRequestDeleteNote={noop}
        onRequestHideAuthorOfNote={noop}
      />,
    );

  it("your own note offers Delete and no Report; others offer Report", () => {
    board([note({ id: "mine", isMine: true }), note({ id: "theirs" })]);
    expect(screen.getAllByRole("button", { name: "Report this note" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Delete your note" })).toHaveLength(1);
  });

  it("says Reply on a quiet note and counts otherwise, with relative times", () => {
    const yesterday = new Date(Date.now() - 26 * 3600_000).toISOString();
    const reply = { id: "x", isMine: false, nickname: "A", avatar: "fox", content: "hi", createdAt: yesterday };
    board([
      note({ id: "a", createdAt: new Date(Date.now() - 2 * 3600_000).toISOString() }),
      note({ id: "b", createdAt: yesterday, replies: [reply] as TalkNote["replies"] }),
    ]);
    expect(screen.getByText("Reply")).toBeInTheDocument();
    expect(screen.getByText("1 reply")).toBeInTheDocument();
    expect(screen.queryByText("0 replies")).toBeNull();
    expect(screen.getByText("2h ago")).toBeInTheDocument();
    expect(screen.getByText("Yesterday")).toBeInTheDocument();
  });
});

describe("talk sheets", () => {
  it("says who you are replying as before the reply field", () => {
    render(
      <RepliesDrawer
        selectedNote={note()}
        onClose={noop}
        replyContent=""
        setReplyContent={noop}
        replyProfanityWarning={false}
        submittingReply={false}
        profile={profile}
        onPostReply={noop}
        onRequestDeleteReply={noop}
        onRequestReportReply={noop}
        onRequestHideAuthorOfReply={noop}
      />,
    );
    const who = screen.getByText(/Replying as/);
    const field = screen.getByPlaceholderText("Add a friendly reply...");
    expect(who.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/Reply as:/)).toBeNull();
  });

  it("the note field has no resize grip and a short plain placeholder", () => {
    render(
      <DropNoteSheet
        isOpen
        onClose={noop}
        noteContent=""
        setNoteContent={noop}
        profanityWarning={false}
        submittingNote={false}
        profile={profile}
        onDropNote={noop}
      />,
    );
    const field = screen.getByPlaceholderText("What's on your mind? Keep it short and kind.");
    expect(field).toHaveClass("resize-none");
    expect(field).not.toHaveClass("resize-y");
    // The moderation disclosure is unchanged.
    expect(screen.getByText("Posts are checked automatically, including by an AI service, to keep this space safe.")).toBeInTheDocument();
  });
});

describe("WriteMindly", () => {
  it("replies sit in a bubble beside the WriteMindly mark and keep Copy", () => {
    Element.prototype.scrollTo = vi.fn();
    render(
      <MessageList
        messages={[{ id: "m1", sender: "model", text: "That sounds like a lot.", timestamp: new Date() }]}
        isLoading={false}
        returning
        onStarter={noop}
        onRetry={noop}
      />,
    );
    const text = screen.getByText("That sounds like a lot.");
    expect(text).toHaveClass("bg-card");
    expect(text.closest("[data-index]")?.querySelector("svg.lucide-sparkles")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Copy this reply" })).toBeInTheDocument();
  });

  it("consent reads heading first, then the unchanged crisis line and link", () => {
    render(
      <MemoryRouter>
        <ConsentScreen declined={false} hasPending={false} onAllow={noop} onDecline={noop} onReview={noop} />
      </MemoryRouter>,
    );
    const heading = screen.getByRole("heading", { name: "Before you start" });
    const link = screen.getByRole("link", { name: "See helplines near you" });
    expect(link).toHaveAttribute("href", "/crisis");
    expect(heading.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link.closest("p")).toHaveTextContent(
      "If you are in crisis or in danger right now, you don’t need to allow anything first. See helplines near you.",
    );
    const allow = screen.getByRole("button", { name: "Allow and continue" });
    expect(link.compareDocumentPosition(allow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("the declined state still leads with the crisis line", () => {
    render(
      <MemoryRouter>
        <ConsentScreen declined hasPending={false} onAllow={noop} onDecline={noop} onReview={noop} />
      </MemoryRouter>,
    );
    expect(within(document.body).getByRole("link", { name: "See helplines near you" })).toHaveAttribute("href", "/crisis");
  });
});
