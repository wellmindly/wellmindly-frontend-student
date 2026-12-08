import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom";
import { ResultView } from "../components/discover/ResultView";
import { ReportInsights } from "../components/dashboard/report/ReportInsights";
import { TESTS } from "../components/discover/types";
import {
  bandForAnswers,
  displayClassification,
  frequencyLabel,
  frequencyStep,
  needsSupportFloor,
} from "../lib/wellbeing";
import { checkinCopy } from "../lib/checkinCopy";
import type { TimelinePoint } from "../types/student";

vi.mock("../services/api", () => ({
  default: {
    post: (url: string) =>
      url.endsWith("/insight") ? Promise.resolve({ data: { available: false } }) : Promise.resolve({ data: {} }),
    get: vi.fn(),
  },
  apiErrorMessage: vi.fn(),
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

// Per-dimension percentages exactly as scoreProfile produces them: 0/33/67/100.
const only = (mood: number) => ({ Interest: 0, Mood: mood, Sleep: 0, Energy: 0, Appetite: 0 });
const WELLBEING = "Wellbeing check-in";

describe("frequency wording", () => {
  it("maps the four stored values to the four answers", () => {
    expect([0, 33, 67, 100].map(frequencyLabel)).toEqual([
      "Not at all",
      "Several days",
      "More than half the days",
      "Nearly every day",
    ]);
    expect(frequencyStep(33)).toBe(1);
    expect(frequencyStep(0)).toBe(0);
  });
});

describe("item-level support floor", () => {
  it("fires on Mood answered more than half the days or nearly every day, and only then", () => {
    expect(needsSupportFloor(only(0))).toBe(false);
    expect(needsSupportFloor(only(33))).toBe(false);
    expect(needsSupportFloor(only(67))).toBe(true);
    expect(needsSupportFloor(only(100))).toBe(true);
    expect(needsSupportFloor(undefined)).toBe(false);
    // Another item at 100 does not trigger it: only the low-mood item does.
    expect(needsSupportFloor({ ...only(0), Sleep: 100 })).toBe(false);
  });

  it("'Nearly every day' on low mood with everything else 0 is never 'steady'", () => {
    const scores = only(100); // total = 3
    expect(bandForAnswers(3, scores).label).not.toBe("A steady couple of weeks");
    const copy = checkinCopy(WELLBEING, 3, scores)!;
    expect(copy.supportFirst).toBe(true);
    expect(copy.headline).not.toMatch(/steady/i);
    expect(copy.label).not.toMatch(/steady/i);
    expect(copy.narrative).toMatch(/nearly every day/);
    expect(copy.tip).not.toMatch(/check in again/i);
    expect(copy.tip).toMatch(/counselor/);
  });

  it("'More than half the days' also lifts the result", () => {
    const copy = checkinCopy(WELLBEING, 2, only(67))!;
    expect(copy.supportFirst).toBe(true);
    expect(copy.narrative).toMatch(/more than half the days/);
  });

  it("leaves a genuinely steady result alone", () => {
    const copy = checkinCopy(WELLBEING, 1, only(33))!;
    expect(copy.band).toBe("steady");
    expect(copy.supportFirst).toBe(false);
    expect(copy.tip).toMatch(/check in again/i);
  });

  it("keeps the higher bands' headline and adds support", () => {
    const copy = checkinCopy(WELLBEING, 10, { Interest: 100, Mood: 67, Sleep: 67, Energy: 67, Appetite: 0 })!;
    expect(copy.headline).toBe("It's been a demanding stretch.");
    expect(copy.supportFirst).toBe(true);
  });

  it("history shows the lifted label for a row saved as steady", () => {
    expect(displayClassification(WELLBEING, "A steady couple of weeks", 3, only(100))).toBe("Some rough patches");
    expect(displayClassification(WELLBEING, "A steady couple of weeks", 3, only(0))).toBe("A steady couple of weeks");
  });
});

function renderResult(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

describe("result screen", () => {
  it("shows the support block and a counselor step for a floored result", () => {
    const onOpen = vi.fn();
    renderResult(
      <ResultView
        cur={TESTS.phq9}
        data={{ resultId: "r1", kind: "phq9", scores: only(100), total: 3 }}
        accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} onComingSoonClick={onOpen}
      />,
    );
    expect(screen.getByText("One of your answers stood out.")).toBeInTheDocument();
    expect(screen.queryByText(/steady couple of weeks/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /free helplines are here/i })).toHaveAttribute("href", "/crisis");
    expect(screen.getByRole("button", { name: /talk to a counselor/i })).toBeInTheDocument();
  });

  it("a Heavy mood snapshot adds the support step and links to My results", () => {
    const heavy = TESTS.mood.options!.find((o) => o.label === "Heavy")!;
    renderResult(
      <ResultView
        cur={TESTS.mood}
        data={{ resultId: "r2", kind: "picture", pictureOption: heavy }}
        accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} onComingSoonClick={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: /free helplines are here/i })).toHaveAttribute("href", "/crisis");
    expect(screen.getByRole("button", { name: /talk to a counselor/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My results" })).toHaveAttribute("href", "/dashboard?tab=assessments");
    expect(screen.queryByText(/moodboard/i)).not.toBeInTheDocument();
  });

  it("a Bright mood snapshot has no support block", () => {
    const bright = TESTS.mood.options!.find((o) => o.label === "Bright")!;
    renderResult(
      <ResultView
        cur={TESTS.mood}
        data={{ resultId: "r3", kind: "picture", pictureOption: bright }}
        accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} onComingSoonClick={() => {}}
      />,
    );
    expect(screen.queryByTestId("support-notice")).not.toBeInTheDocument();
  });
});

describe("report modal", () => {
  const report = (scores: Record<string, number>, score: number): TimelinePoint =>
    ({
      id: "x", date: new Date().toISOString(), quizTitle: "PHQ-9 screening", score, maxScore: 15,
      percentage: 20, classification: "A steady couple of weeks", answers: { scores },
    }) as unknown as TimelinePoint;

  it("shows Several days as Several days, not Not at all", () => {
    renderResult(<ReportInsights report={report({ ...only(0), Sleep: 33 }, 1)} />);
    expect(screen.getByText("Several days")).toBeInTheDocument();
  });

  it("shows helplines and a counselor link for a floored row saved as steady", () => {
    const onNavigate = vi.fn();
    renderResult(<ReportInsights report={report(only(100), 3)} onNavigate={onNavigate} />);
    expect(screen.getByRole("link", { name: /free helplines are here/i })).toHaveAttribute("href", "/crisis");
    expect(screen.getByRole("link", { name: /book a time with a counselor/i })).toHaveAttribute(
      "href",
      "/dashboard?tab=sessionbooking",
    );
    expect(screen.queryByText(/steady couple of weeks/i)).not.toBeInTheDocument();
  });
});
