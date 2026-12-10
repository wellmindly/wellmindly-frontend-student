import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom";
import { ResultView } from "../components/discover/ResultView";
import { ReportInsights } from "../components/dashboard/report/ReportInsights";
import { TESTS, pickArchetype, dimWords, HUB_TAGLINE, DISCOVER_TEST_ORDER } from "../components/discover/types";
import { rankProfile, levelAtCut, scoreValues, isFullyLevel } from "../components/discover/rank";
import { type DimInfo, STRENGTH_INFO, TRAIT_INFO, VALUE_INFO, fallbackFeedback, fallbackMood, MOOD_COPY } from "../components/discover/insights";
import type { TimelinePoint } from "../types/student";

const pdf = vi.fn();
vi.mock("../components/discover/assessmentPdf", () => ({ downloadAssessmentPdf: (a: unknown) => pdf(a) }));
vi.mock("../services/api", () => ({
  default: {
    post: (url: string) => (url.endsWith("/insight") ? Promise.resolve({ data: { available: false } }) : Promise.resolve({ data: {} })),
    get: vi.fn(),
  },
  apiErrorMessage: vi.fn(),
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));
beforeEach(() => pdf.mockReset());

const dims = (t: { items?: { d: string }[] }) => [...new Set((t.items ?? []).map((i) => i.d))];
const flat = (names: string[], v: number) => Object.fromEntries(names.map((n) => [n, v]));

describe("rank-based tiers", () => {
  it("all-Agree is level, not twelve 'real strengths'", () => {
    const sc = flat(dims(TESTS.strengths), 75);
    const r = rankProfile(sc);
    expect(r).toHaveLength(12);
    expect(isFullyLevel(r)).toBe(true);
    expect(Object.values(dimWords(sc)).every((w) => w === "Sits level")).toBe(true);
  });
  it("splits a varied profile into thirds, never calling the lowest a deficit", () => {
    const names = dims(TESTS.strengths);
    const sc = Object.fromEntries(names.map((n, i) => [n, 100 - i * 8]));
    const tiers = rankProfile(sc).map((r) => r.tier);
    expect(tiers.filter((t) => t === "high")).toHaveLength(4);
    expect(tiers.filter((t) => t === "mid")).toHaveLength(4);
    expect(tiers.filter((t) => t === "low")).toHaveLength(4);
    const words = Object.values(dimWords(sc)).join(" ");
    expect(words).toMatch(/Leans strongly/);
    expect(words).not.toMatch(/room to grow|developing|real strength/i);
  });
  it("breaks ties by question order and flags them", () => {
    const r = rankProfile({ A: 50, B: 75, C: 75, D: 25 });
    expect(r.map((x) => x.name)).toEqual(["B", "C", "A", "D"]);
    expect(r[0]).toMatchObject({ rank: 1, tied: true });
    expect(r[1]).toMatchObject({ rank: 1, tied: true });
    expect(r[2]).toMatchObject({ rank: 3, tied: false });
  });
  it("reports a tie that straddles the top-N cut", () => {
    const names = dims(TESTS.strengths);
    const sc = Object.fromEntries(names.map((n, i) => [n, i < 4 ? 100 : i < 7 ? 75 : 25]));
    expect(levelAtCut(rankProfile(sc), 5)).toEqual(names.slice(4, 7));
    expect(levelAtCut(rankProfile({ ...sc, [names[4]]: 90 }), 5)).toBeNull();
  });
});

describe("values pairs and tie-break", () => {
  const pairs = TESTS.values.pairs!;
  const count: Record<string, number> = {};
  pairs.flat().forEach((o) => (count[o.v] = (count[o.v] || 0) + 1));
  it("each value appears equally often, and no pairing repeats", () => {
    expect(Object.keys(count)).toHaveLength(6);
    expect(new Set(Object.values(count))).toEqual(new Set([3]));
    const keys = pairs.map((p) => p.map((o) => o.v).sort().join("|"));
    expect(new Set(keys).size).toBe(pairs.length);
  });
  it("breaks a tie head-to-head and reports what is still level", () => {
    // Always pick the first option.
    const res = scoreValues(pairs.map((p) => p[0].v), pairs);
    expect(res.order).toHaveLength(6);
    expect(Object.values(res.scores).every((x) => x >= 0 && x <= 100)).toBe(true);
    // Everything pick the second option: still deterministic.
    const again = scoreValues(pairs.map((p) => p[0].v), pairs);
    expect(again.order).toEqual(res.order);
  });
  it("two tied values that met: the one picked wins", () => {
    const p = [[{ v: "A" }, { v: "B" }], [{ v: "A" }, { v: "C" }], [{ v: "B" }, { v: "C" }]];
    // A beats B, C beats A, B beats C: a cycle, all 1 win each -> all level.
    expect(scoreValues(["A", "C", "B"], p).levels).toEqual([["A", "B", "C"]]);
    // A beats B, A beats C, B beats C: A first, B second, no tie.
    const r = scoreValues(["A", "A", "B"], p);
    expect(r.order).toEqual(["A", "B", "C"]);
    expect(r.levels).toEqual([]);
  });
});

describe("personality archetypes", () => {
  const traits = dims(TESTS.bigfive);
  it("every pair of traits gets a named archetype, none generic", () => {
    const seen = new Set<string>();
    for (let i = 0; i < traits.length; i++)
      for (let j = i + 1; j < traits.length; j++) {
        const sc = Object.fromEntries(traits.map((t) => [t, 10]));
        sc[traits[i]] = 100;
        sc[traits[j]] = 90;
        const a = pickArchetype(sc);
        expect(a.name).not.toMatch(/^The (Openness|Conscientiousness|Extraversion|Warmth|Steadiness)$/);
        expect(a.name).not.toBe("Your own mix");
        seen.add(a.name);
      }
    expect(seen.size).toBe(10);
  });
  it("all traits equal: no invented leader", () => {
    expect(pickArchetype(flat(traits, 75)).name).toBe("The All-rounder");
  });
});

describe("dimension explanations", () => {
  it("every strength, trait and value has what / student / tip / ease, each at most 25 words", () => {
    const check = (info: Record<string, DimInfo>, names: string[]) =>
      names.forEach((n) => {
        expect(info[n]).toBeTruthy();
        for (const k of ["what", "student", "tip", "ease"] as const) {
          const t = info[n][k];
          expect(t.length).toBeGreaterThan(10);
          expect(t.split(/\s+/).length).toBeLessThanOrEqual(25);
          expect(t).not.toMatch(/journey|wellness|mental health|resilien|transform|empower/i);
        }
      });
    check(STRENGTH_INFO, dims(TESTS.strengths));
    check(TRAIT_INFO, dims(TESTS.bigfive));
    check(VALUE_INFO, [...new Set(TESTS.values.pairs!.flat().map((o) => o.v))]);
  });
  it("mood has copy for every option", () => {
    TESTS.mood.options!.forEach((o) => expect(MOOD_COPY[o.label]).toBeTruthy());
  });
});

describe("non-AI 'What stood out' and 'Try this'", () => {
  const names = dims(TESTS.strengths);
  const varied = (topIdx: number, lowIdx: number) =>
    Object.fromEntries(names.map((n, i) => [n, i === topIdx ? 100 : i === lowIdx ? 0 : 50]));
  it("varies with the student's top and lowest dimension", () => {
    const a = fallbackFeedback("strengths", varied(0, 1))!;
    const b = fallbackFeedback("strengths", varied(2, 3))!;
    expect(a.tip).not.toBe(b.tip);
    expect(a.insights.join()).toContain("Curiosity");
    expect(b.insights.join()).toContain("Kindness");
    expect(a.insights.join()).toContain("Creativity");
    expect(a.insights.join()).not.toMatch(/room to grow/i);
  });
  it("says so when everything sits level", () => {
    const f = fallbackFeedback("strengths", flat(names, 75))!;
    expect(f.insights[0]).toMatch(/sit level/);
  });
  it("names a tie at the edge of the top five", () => {
    const sc = Object.fromEntries(names.map((n, i) => [n, i < 4 ? 100 : i < 7 ? 75 : 25]));
    expect(fallbackFeedback("strengths", sc, { topN: 5 })!.insights.join(" ")).toMatch(/sit level for the last place/);
  });
  it("works for traits, values and mood", () => {
    expect(fallbackFeedback("bigfive", { Openness: 90, Conscientiousness: 20, Extraversion: 50, Warmth: 60, Steadiness: 40 })!.tip).toMatch(/new/);
    expect(fallbackFeedback("values", { Adventure: 100, Security: 0, Connection: 67, Achievement: 33, Freedom: 67, Growth: 33 })!.insights.length).toBeGreaterThan(1);
    expect(fallbackMood("Tangled")!.tip).toMatch(/three things/);
  });
});

function renderResult(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}
const base = { accent: "red", cardRef: { current: null }, onRetake: () => {}, goTo: () => {} };

describe("result screen for profiles", () => {
  const names = dims(TESTS.strengths);
  const scores = Object.fromEntries(names.map((n, i) => [n, 100 - i * 8]));

  it("opens the ranking and 'What stood out' with explanations, with no AI", () => {
    renderResult(<ResultView cur={TESTS.strengths} data={{ resultId: "r", kind: "strengths", top: names.slice(0, 5), scores }} {...base} />);
    expect(screen.getByRole("button", { name: "Your 12 strengths" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "What stood out" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Wanting to explore, ask questions/)).toBeInTheDocument();
    expect(screen.getAllByText("Leans strongly").length).toBeGreaterThan(0);
    expect(screen.queryByText(/room to grow/i)).not.toBeInTheDocument();
  });

  it("all-equal strengths show a level headline and no top-five card", () => {
    renderResult(<ResultView cur={TESTS.strengths} data={{ resultId: "r", kind: "strengths", top: names.slice(0, 5), scores: flat(names, 75) }} {...base} />);
    expect(screen.getByText(/sit level/i, { selector: "h2 *, h2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Your card" })).not.toBeInTheDocument();
  });

  it("values: a level top is not presented as a winner", () => {
    renderResult(
      <ResultView cur={TESTS.values} data={{ resultId: "r", kind: "values", top: ["Adventure", "Growth"], scores: { Adventure: 67, Growth: 67, Security: 33, Freedom: 33, Connection: 33, Achievement: 33 }, levels: [["Adventure", "Growth"]] }} {...base} />,
    );
    expect(screen.getAllByRole("heading", { level: 2 })[0].textContent).toMatch(/Adventure and Growth sit level/);
    expect(screen.getByRole("button", { name: "All six values" })).toHaveAttribute("aria-expanded", "true");
  });

  it("the PDF carries the on-screen headline, narrative, tip and dimension words", async () => {
    renderResult(<ResultView cur={TESTS.bigfive} data={{ resultId: "r", kind: "bigfive", archetype: pickArchetype({ Openness: 100, Warmth: 90, Conscientiousness: 10, Extraversion: 20, Steadiness: 30 }), scores: { Openness: 100, Warmth: 90, Conscientiousness: 10, Extraversion: 20, Steadiness: 30 } }} {...base} />);
    fireEvent.click(screen.getByRole("button", { name: /save (as )?pdf/i }));
    await waitFor(() => expect(pdf).toHaveBeenCalled());
    const a = pdf.mock.calls[0][0];
    expect(a.headline).toBe("You're The Storyteller.");
    expect(a.narrative).toMatch(/Imaginative and warm/);
    expect(a.tip).toBeTruthy();
    expect(a.insights.length).toBeGreaterThan(0);
    expect(a.dimensions[0][0]).toBe("Openness");
    expect(a.dimensionWord("Openness", 100)).toBe("Leans strongly");
  });

  it("a mood result gets non-AI insight and tip", () => {
    const o = TESTS.mood.options!.find((x) => x.label === "Tangled")!;
    renderResult(<ResultView cur={TESTS.mood} data={{ resultId: "r", kind: "picture", pictureOption: o }} {...base} />);
    expect(screen.getByText(/lot is on your mind/)).toBeInTheDocument();
  });
});

describe("report modal for profiles", () => {
  const report = (title: string, answers: unknown, classification = "x"): TimelinePoint =>
    ({ id: "1", date: new Date().toISOString(), quizTitle: title, score: 100, maxScore: 40, percentage: 100, classification, answers, aiFeedback: null, quizCategory: "x" }) as unknown as TimelinePoint;

  it("shows ranked bars with the same words, and no wrong 'total score above' text", () => {
    renderResult(<ReportInsights report={report("Personality profile", { scores: { Openness: 100, Warmth: 90, Conscientiousness: 10, Extraversion: 20, Steadiness: 30 } })} />);
    expect(screen.getAllByText("Leans strongly").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Gets less attention now").length).toBeGreaterThan(0);
    expect(screen.queryByText(/total score/i)).not.toBeInTheDocument();
    expect(screen.getByText(/new experiences|new ideas/)).toBeInTheDocument();
  });
  it("values saved with only the top two still show them", () => {
    renderResult(<ReportInsights report={report("What matters most", { top: ["Freedom", "Growth"] }, "Freedom + Growth")} />);
    expect(screen.getByText("Freedom")).toBeInTheDocument();
    expect(screen.queryByText(/total score/i)).not.toBeInTheDocument();
  });
  it("mood shows the pick and a Heavy pick links to helplines", () => {
    renderResult(<ReportInsights report={report("Mood snapshot", {}, "Heavy")} />);
    expect(screen.getByText("heavy")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /free helplines are here/i })).toHaveAttribute("href", "/crisis");
  });
});

describe("hub copy", () => {
  it("says the real number of tests and no stress quiz", () => {
    expect(HUB_TAGLINE).toBe("Five short tests, private to you. Never a diagnosis.");
    expect(DISCOVER_TEST_ORDER).toHaveLength(5);
  });
});
