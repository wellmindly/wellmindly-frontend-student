import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AssessmentsTab } from "../components/dashboard/AssessmentsTab";
import { ReportScorePanels } from "../components/dashboard/report/ReportScorePanels";
import { DimensionBar } from "../components/dashboard/report/DimensionBar";
import { TodayCard } from "../components/dashboard/overview/TodayCard";
import { TalkRoomList } from "../components/talk/TalkRoomList";
import { ErrorState } from "../components/ui";
import { TAB_LABELS } from "../components/dashboard/navLabels";
import { displayQuizTitle } from "../lib/wellbeing";
import { capitalize, countWord } from "../lib/format";
import type { ResultsData, TimelinePoint } from "../types/student";

const point = (over: Partial<TimelinePoint>): TimelinePoint =>
  ({
    id: "r1",
    date: "2026-12-04T10:00:00Z",
    score: 10,
    maxScore: 15,
    percentage: 67,
    classification: "A demanding stretch",
    aiFeedback: null,
    answers: null,
    quizTitle: "Wellbeing check-in",
    ...over,
  }) as TimelinePoint;

const results = (timeline: TimelinePoint[]): ResultsData =>
  ({
    userId: "u1",
    totalAttempts: timeline.length,
    averageScore: 0,
    latestResult: timeline[timeline.length - 1],
    timeline,
    distribution: {},
    quizBreakdown: [],
  }) as unknown as ResultsData;

const tabProps = {
  setSelectedReport: vi.fn(),
  historyPage: 1,
  setHistoryPage: vi.fn(),
  onExploreDiscover: vi.fn(),
  onStartScreening: vi.fn(),
};

describe("one name per thing", () => {
  it("the six-item check-in is shown as the Two-week check-in; stored titles are untouched", () => {
    expect(displayQuizTitle("Emotional check-in")).toBe("Two-week check-in");
    expect(displayQuizTitle("Wellbeing check-in")).toBe("Wellbeing check-in");
    expect(displayQuizTitle("Mood snapshot")).toBe("Mood snapshot");
    expect(TAB_LABELS.checkin).toBe("Two-week check-in");
    expect(TAB_LABELS.writemindly).toBe("Write");
  });

  it("count words and capitalisation helpers", () => {
    expect(countWord(5)).toBe("five");
    expect(countWord(6)).toBe("six");
    expect(countWord(12)).toBe("12");
    expect(capitalize("sleep")).toBe("Sleep");
  });

  it("Home names the faces 'Daily mood'", () => {
    render(<TodayCard dailyMood={null} onDailyCheckin={() => {}} status="ready" />);
    expect(screen.getByText("Daily mood")).toBeInTheDocument();
  });

  it("Talk's page title matches the nav, with the brand name in the subtitle", () => {
    render(<TalkRoomList profile={null} rooms={[]} loadingRooms={false} onSelectRoom={() => {}} />);
    expect(screen.getByRole("heading", { level: 2, name: "Talk" })).toBeInTheDocument();
    expect(screen.getByText(/^TalkMindly · anonymous notes/)).toBeInTheDocument();
  });
});

describe("My results", () => {
  it("history is a flat list with a short meta line and the display title", () => {
    render(
      <AssessmentsTab
        {...tabProps}
        resultsData={results([
          point({ id: "a", quizTitle: "Emotional check-in", score: 12, maxScore: 30, classification: "x" }),
          point({ id: "b" }),
        ])}
      />,
    );
    expect(screen.getByRole("heading", { name: "History" })).toBeInTheDocument();
    expect(screen.getAllByText("Two-week check-in").length).toBeGreaterThan(0);
    expect(screen.queryByText(/Completed on/)).not.toBeInTheDocument();
    // No marketing banner; a normal card with one action.
    expect(screen.queryByText(/Deepen your insights/)).not.toBeInTheDocument();
    expect(screen.getByText("Strengths, values and personality. Two minutes each.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Browse quizzes/ }));
    expect(tabProps.onExploreDiscover).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Start the check-in" })).not.toBeInTheDocument();
    // A student with results can still retake the Wellbeing check-in, from one place.
    const retake = screen.getAllByRole("button", { name: "Take the wellbeing check-in" });
    expect(retake).toHaveLength(1);
    fireEvent.click(retake[0]);
    expect(tabProps.onStartScreening).toHaveBeenCalled();
  });

  it("a Wellbeing check-in result shows its band, not a bar that fills as things get heavier", () => {
    const { container } = render(<AssessmentsTab {...tabProps} resultsData={results([point({})])} />);
    const strip = screen.getByRole("list", { name: /Where this sits: A demanding stretch/ });
    expect(strip.querySelector('[aria-current="true"]')).toHaveTextContent("A demanding stretch");
    expect(screen.getAllByText("More hard days").length).toBeGreaterThan(0);
    // The plum fill bar is not drawn for this instrument.
    expect(container.querySelector(".bg-plum-100 > div")).toBeNull();
  });

  it("check-in scores over time sit in My results once there are two to join", () => {
    const { rerender } = render(<AssessmentsTab {...tabProps} resultsData={results([point({})])} />);
    expect(screen.queryByRole("heading", { name: "Check-in scores" })).not.toBeInTheDocument();
    rerender(
      <AssessmentsTab
        {...tabProps}
        resultsData={results([point({ id: "r0", date: "2026-11-20T10:00:00Z", score: 6, percentage: 40 }), point({})])}
      />,
    );
    expect(screen.getByRole("heading", { name: "Check-in scores" })).toBeInTheDocument();
    // Already in My results: no link back to itself.
    expect(screen.queryByRole("button", { name: "My results" })).not.toBeInTheDocument();
  });

  it("the report panel uses the same band strip", () => {
    render(<ReportScorePanels report={point({ score: 2, classification: "" })} />);
    expect(screen.getByRole("list", { name: /A steady couple of weeks/ })).toBeInTheDocument();
  });

  it("dimension labels are capitalised", () => {
    render(<DimensionBar label="sleep" status="Low" statusColor="" barColor="" width="10%" />);
    expect(screen.getByText("Sleep")).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("retry is a visible, bordered secondary button", () => {
    const retry = vi.fn();
    render(<ErrorState onRetry={retry} />);
    const btn = screen.getByRole("button", { name: /try again/i });
    expect(btn.className).toMatch(/border/);
    expect(btn.className).toMatch(/bg-plum-50/);
    fireEvent.click(btn);
    expect(retry).toHaveBeenCalled();
  });
});
