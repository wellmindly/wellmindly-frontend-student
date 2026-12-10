import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { TodayShelf, nextQuizId } from "../components/dashboard/overview/TodayShelf";
import { StartHere, START_HERE_KEY } from "../components/dashboard/overview/StartHere";
import { WeekStrip, lastSevenDays } from "../components/dashboard/overview/WeekStrip";
import { OverviewTab } from "../components/dashboard/OverviewTab";
import { completedTestIds } from "../components/discover/types";
import { MOODS } from "../lib/mood";
import {
  recallRoomName,
  rememberPendingNote,
  rememberRoom,
  forgetRoom,
  takePendingNote,
} from "../components/talk/roomMemory";
import type { TalkActivityItem } from "../lib/talkActivity";

const reply: TalkActivityItem = {
  noteId: "n1",
  roomId: "r1",
  roomName: "Exam stress",
  notePreview: "Three exams",
  newReplies: 1,
  lastReplyAt: "2026-12-10T10:00:00Z",
};

const handlers = () => ({ onOpenWrite: vi.fn(), onOpenTalk: vi.fn(), onStartQuiz: vi.fn() });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("TodayShelf", () => {
  it("offers Write, Talk and the next untaken quiz", () => {
    const h = handlers();
    render(<TodayShelf doneIds={new Set(["mood"])} {...h} />);
    const rows = screen.getAllByRole("button");
    expect(rows).toHaveLength(3);
    expect(screen.getByText("Write it out")).toBeInTheDocument();
    expect(screen.getByText("Read notes from other students")).toBeInTheDocument();
    expect(screen.getByText("Next quiz: Signature strengths")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Next quiz: Signature strengths"));
    expect(h.onStartQuiz).toHaveBeenCalledWith("strengths");
    fireEvent.click(screen.getByText("Write it out"));
    expect(h.onOpenWrite).toHaveBeenCalled();
  });

  it("adds a counselor row when booking is offered, and never more than four rows", () => {
    const book = vi.fn();
    render(<TodayShelf doneIds={new Set()} talkActivity={[reply]} {...handlers()} onBookSession={book} />);
    expect(screen.getAllByRole("button")).toHaveLength(4);
    fireEvent.click(screen.getByText("Talk to a counselor"));
    expect(book).toHaveBeenCalled();
  });

  it("names the room the student was last in", () => {
    render(<TodayShelf doneIds={new Set()} lastRoomName="Sleep" {...handlers()} />);
    expect(screen.getByText("See what others said in Sleep")).toBeInTheDocument();
  });

  it("an unseen reply leads and opens that note", () => {
    const h = handlers();
    render(<TodayShelf doneIds={new Set()} talkActivity={[reply]} {...h} />);
    const rows = screen.getAllByRole("button");
    expect(rows[0]).toHaveTextContent("Someone replied to your note");
    fireEvent.click(rows[0]);
    expect(h.onOpenTalk).toHaveBeenCalledWith(reply);
    // The generic Talk row is replaced, not repeated.
    expect(screen.queryByText("Read notes from other students")).toBeNull();
  });

  it("hides the quiz row when every quiz is done and Write when it is switched off", () => {
    const all = new Set(["mood", "strengths", "bigfive", "values", "strengthshadow"]);
    expect(nextQuizId(all)).toBeNull();
    render(<TodayShelf doneIds={all} onOpenTalk={vi.fn()} onStartQuiz={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByText(/Next quiz/)).toBeNull();
    expect(screen.queryByText("Write it out")).toBeNull();
  });

  it("has no streak or pressure language", () => {
    render(<TodayShelf doneIds={new Set()} talkActivity={[reply]} {...handlers()} />);
    expect(document.body.textContent ?? "").not.toMatch(/streak|don't lose|keep it up|!/i);
  });

  it("completedTestIds matches stored titles", () => {
    expect([...completedTestIds([{ quizTitle: "Mood snapshot" }, { quizTitle: "Other" }])]).toEqual(["mood"]);
    expect(completedTestIds(undefined).size).toBe(0);
  });
});

describe("room memory for Home", () => {
  it("remembers the room name and a note to open once", () => {
    rememberRoom("r1", "Exam stress");
    expect(recallRoomName()).toBe("Exam stress");
    rememberPendingNote("n1");
    expect(takePendingNote()).toBe("n1");
    expect(takePendingNote()).toBeNull();
    forgetRoom();
    expect(recallRoomName()).toBeNull();
  });
});

describe("StartHere", () => {
  it("shows four one-line rows and stays closed once dismissed", () => {
    const { unmount } = render(<StartHere show />);
    expect(screen.getByRole("heading", { name: "Start here" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Close Start here" }));
    expect(screen.queryByRole("heading", { name: "Start here" })).toBeNull();
    expect(localStorage.getItem(START_HERE_KEY)).toBe("1");
    unmount();
    render(<StartHere show />);
    expect(screen.queryByRole("heading", { name: "Start here" })).toBeNull();
  });

  it("renders nothing when not a first run", () => {
    render(<StartHere show={false} />);
    expect(screen.queryByRole("heading", { name: "Start here" })).toBeNull();
  });
});

describe("Home first run", () => {
  const base = {
    greeting: "Good morning",
    firstName: "Alice",
    resultsData: null,
    onDailyCheckin: vi.fn(),
    onRequestCheckin: vi.fn(),
    onViewAssessments: vi.fn(),
    onStartScreening: vi.fn(),
    onBookSession: vi.fn(),
  };
  const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

  it("a new student sees Start here; it goes once a mood is logged", () => {
    const { unmount } = wrap(<OverviewTab {...base} dailyMood={null} historicalCheckins={[]} />);
    expect(screen.getByRole("heading", { name: "Start here" })).toBeInTheDocument();
    unmount();
    wrap(<OverviewTab {...base} dailyMood={4} historicalCheckins={[]} />);
    expect(screen.queryByRole("heading", { name: "Start here" })).toBeNull();
  });

  it("is not shown while data is still loading", () => {
    wrap(<OverviewTab {...base} dailyMood={null} historicalCheckins={[]} resultsStatus="loading" />);
    expect(screen.queryByRole("heading", { name: "Start here" })).toBeNull();
  });

  it("renders the shelf, with booking, when given somewhere to send the student", () => {
    wrap(<OverviewTab {...base} dailyMood={3} historicalCheckins={[]} shelf={handlers()} />);
    expect(screen.getByRole("heading", { name: "For today" })).toBeInTheDocument();
    expect(screen.getByText("Talk to a counselor")).toBeInTheDocument();
  });

  it("on a low day the shelf leaves booking to the next-step card", () => {
    wrap(<OverviewTab {...base} dailyMood={2} historicalCheckins={[]} shelf={handlers()} />);
    expect(screen.queryByText("Talk to a counselor")).toBeNull();
    expect(screen.getByRole("button", { name: "Book a session" })).toBeInTheDocument();
  });
});

describe("WeekStrip today", () => {
  it("today's dot uses the Home card's mood before the rows come back", () => {
    const days = lastSevenDays([], new Date("2026-12-10T12:00:00"), 4);
    expect(days[6].rating).toBe(4);
    expect(days.slice(0, 6).every((d) => d.rating === null)).toBe(true);
  });

  it("shows a colour key and a plain count, not a streak", () => {
    render(<WeekStrip historicalCheckins={[]} open={false} onToggle={() => {}} controlsId="x" todayRating={5} />);
    for (const m of MOODS) expect(screen.getByText(m.label)).toBeInTheDocument();
    expect(screen.getByText("1 of 7 days logged")).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toMatch(/streak/i);
  });
});

describe("mood reflection copy", () => {
  it("is plain and student-shaped: no exclamation marks, no 'colleague' or 'thrive'", () => {
    for (const m of MOODS) {
      const text = `${m.affirmation.title} ${m.affirmation.message} ${m.summary}`;
      expect(text).not.toMatch(/!|colleague|thriv/i);
    }
  });
});

describe("save announcement", () => {
  it("the Today summary is a polite live region that names the saved mood", async () => {
    const { TodayCard } = await import("../components/dashboard/overview/TodayCard");
    render(
      <MemoryRouter>
        <TodayCard dailyMood={4} onDailyCheckin={() => {}} />
      </MemoryRouter>,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Mood saved: Good.");
  });
});
