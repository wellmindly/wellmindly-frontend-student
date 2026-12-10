import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { OverviewTab } from "../components/dashboard/OverviewTab";
import { NextStep, pickNextAction } from "../components/dashboard/overview/NextStep";
import { lastSevenDays } from "../components/dashboard/overview/WeekStrip";
import type { LatestResult } from "../types/student";

const NOW = new Date("2026-06-10T10:00:00").getTime();
const latest = (daysAgo: number): LatestResult => ({
  score: 12, maxScore: 30, classification: "ok", aiFeedback: null, answers: null,
  date: new Date(NOW - daysAgo * 864e5).toISOString(), quizTitle: "Emotional check-in",
});

const baseProps = {
  greeting: "Good morning",
  firstName: "Alice",
  dailyMood: null as number | null,
  resultsData: null,
  onDailyCheckin: vi.fn(),
  onRequestCheckin: vi.fn(),
  onViewAssessments: vi.fn(),
  onStartScreening: vi.fn(),
  onBookSession: vi.fn(),
};

describe("pickNextAction", () => {
  it("asks nothing until today's mood is logged", () => {
    expect(pickNextAction(null, null, NOW)).toBeNull();
  });
  it("offers a counselor after a hard day", () => {
    expect(pickNextAction(1, latest(1), NOW)?.cta).toBe("Book a session");
  });
  it("offers the first check-in when there is none", () => {
    expect(pickNextAction(4, null, NOW)?.title).toBe("Take the two-week check-in");
    // The question count comes from the quiz, not from hand-typed copy.
    expect(pickNextAction(4, null, NOW)?.support).toMatch(/^Six short questions/);
  });
  it("offers a refresh once the last check-in is over 14 days old", () => {
    expect(pickNextAction(4, latest(20), NOW)?.title).toMatch(/fresh two-week check-in/);
  });
  it("shows nothing when nothing is due, never an 'up to date' card", () => {
    expect(pickNextAction(4, latest(2), NOW)).toBeNull();
  });
});

describe("NextStep actions", () => {
  it("wires the book button", () => {
    const onBook = vi.fn();
    render(
      <MemoryRouter>
        <NextStep dailyMood={2} latestResult={null} onStartScreening={vi.fn()} onBookSession={onBook} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Book a session" }));
    expect(onBook).toHaveBeenCalled();
  });

  it("low mood: a quiet Crisis helplines link to /crisis sits in the card", () => {
    render(
      <MemoryRouter>
        <NextStep dailyMood={1} latestResult={latest(1)} onStartScreening={vi.fn()} onBookSession={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Crisis helplines" })).toHaveAttribute("href", "/crisis");
  });

  it("other next actions do not carry the helplines link", () => {
    render(
      <MemoryRouter>
        <NextStep dailyMood={4} latestResult={null} onStartScreening={vi.fn()} onBookSession={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { name: "Crisis helplines" })).not.toBeInTheDocument();
  });
});

describe("lastSevenDays", () => {
  it("returns seven days ending today and the last row of a day wins", () => {
    const today = new Date("2026-06-10T12:00:00");
    const days = lastSevenDays(
      [
        { id: "1", rating: 2, createdAt: "2026-06-10T08:00:00" },
        { id: "2", rating: 5, createdAt: "2026-06-10T09:00:00" },
        { id: "3", rating: 3, createdAt: "2026-06-06T09:00:00" },
      ] as never,
      today,
    );
    expect(days).toHaveLength(7);
    expect(days[6].rating).toBe(5);
    expect(days[2].rating).toBe(3);
    expect(days[0].rating).toBeNull();
  });
});

describe("OverviewTab", () => {
  Element.prototype.scrollIntoView = vi.fn();

  it("shows the inline mood picker when not checked in, and saves one tap", () => {
    const onDaily = vi.fn();
    render(<OverviewTab {...baseProps} onDailyCheckin={onDaily} />);
    expect(screen.getByText("How are you feeling?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Great/ }));
    expect(onDaily).toHaveBeenCalledWith(5);
  });

  it("shows today's mood with Change once checked in, and Change reopens the picker", () => {
    render(<OverviewTab {...baseProps} dailyMood={3} />);
    expect(screen.getByText("Today: Okay")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByText("How are you feeling?")).toBeInTheDocument();
  });

  it("keeps trends off the main scroll until asked", () => {
    render(<OverviewTab {...baseProps} dailyMood={3} />);
    expect(screen.queryByText("Last 28 days")).not.toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: /this week/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Last 28 days")).toBeInTheDocument();
    expect(screen.queryByText("Check-in scores")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open My results" })).toBeInTheDocument();
  });

  it("does not show promo cards that duplicate the bottom nav", () => {
    render(<OverviewTab {...baseProps} dailyMood={3} />);
    expect(screen.queryByText(/TalkMindly Space/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Book a Session/)).not.toBeInTheDocument();
    expect(screen.queryByText(/up to date/i)).not.toBeInTheDocument();
  });
});
