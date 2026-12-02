import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MoodTrend } from "../components/dashboard/overview/MoodTrend";
import { buildMoodTrend, checkinRuns, summarizeMood } from "../lib/moodTrend";
import type { DailyCheckinRow } from "../types/student";

const NOW = new Date("2026-11-30T09:00:00Z");
const row = (id: string, iso: string, rating: number): DailyCheckinRow => ({
  id,
  userId: "u",
  rating,
  createdAt: iso,
});
/** n days before 30 Nov, at 08:00 UTC. */
const daysAgo = (n: number, rating: number) =>
  row(`r${n}`, new Date(Date.UTC(2026, 10, 30 - n, 8)).toISOString(), rating);

describe("buildMoodTrend", () => {
  it("covers 28 days ending today and leaves missing days null", () => {
    const t = buildMoodTrend([daysAgo(0, 4), daysAgo(2, 2)], NOW, "UTC");
    expect(t.days).toHaveLength(28);
    expect(t.days[27]).toMatchObject({ key: "2026-11-30", rating: 4 });
    expect(t.days[26].rating).toBeNull();
    expect(t.days[25]).toMatchObject({ key: "2026-11-28", rating: 2 });
    expect(t.count).toBe(2);
  });

  it("buckets by the student's local day, not UTC", () => {
    // 20:00 UTC on the 29th is 01:30 on the 30th in Kolkata.
    const late = row("a", "2026-11-29T20:00:00Z", 5);
    const kolkata = buildMoodTrend([late], NOW, "Asia/Kolkata");
    expect(kolkata.days.find((d) => d.rating === 5)?.key).toBe("2026-11-30");
    const utc = buildMoodTrend([late], NOW, "UTC");
    expect(utc.days.find((d) => d.rating === 5)?.key).toBe("2026-11-29");
    // And "today" itself is the local one: 22:00 UTC on the 30th is the 1st in Kolkata.
    const next = buildMoodTrend([], new Date("2026-11-30T22:00:00Z"), "Asia/Kolkata");
    expect(next.days[27].key).toBe("2026-12-01");
  });

  it("keeps the latest row when a day has several", () => {
    const t = buildMoodTrend(
      [row("a", "2026-11-30T01:00:00Z", 1), row("b", "2026-11-30T05:00:00Z", 4)],
      NOW,
      "UTC",
    );
    expect(t.days[27].rating).toBe(4);
    expect(t.count).toBe(1);
  });

  it("averages only the last seven days that have check-ins", () => {
    const t = buildMoodTrend([daysAgo(0, 4), daysAgo(1, 3), daysAgo(9, 1)], NOW, "UTC");
    expect(t.weekAverage).toBe(3.5);
    expect(t.weekCount).toBe(2);
    expect(buildMoodTrend([daysAgo(9, 1)], NOW, "UTC").weekAverage).toBeNull();
  });

  it("ignores rows older than 28 days", () => {
    expect(buildMoodTrend([daysAgo(28, 3), daysAgo(40, 3)], NOW, "UTC").count).toBe(0);
  });
});

describe("checkinRuns", () => {
  it("breaks the line at every missing day", () => {
    const t = buildMoodTrend([daysAgo(0, 4), daysAgo(1, 3), daysAgo(3, 2)], NOW, "UTC");
    const runs = checkinRuns(t.days);
    expect(runs.map((r) => r.length)).toEqual([1, 2]);
  });
});

describe("summarizeMood", () => {
  it("is null under three check-ins", () => {
    expect(summarizeMood(buildMoodTrend([daysAgo(0, 3), daysAgo(1, 3)], NOW, "UTC"))).toBeNull();
  });
  it("says most days when one mood holds a majority", () => {
    const rows = [daysAgo(0, 3), daysAgo(1, 3), daysAgo(2, 3), daysAgo(3, 4)];
    expect(summarizeMood(buildMoodTrend(rows, NOW, "UTC"))).toBe("Most days in the last 4 weeks you felt Okay.");
  });
  it("stays neutral without a majority or with a tie", () => {
    const plurality = [daysAgo(0, 3), daysAgo(1, 3), daysAgo(2, 4), daysAgo(3, 5), daysAgo(4, 1)];
    expect(summarizeMood(buildMoodTrend(plurality, NOW, "UTC"))).toBe(
      "Okay was the mood you logged most in the last 4 weeks.",
    );
    const tie = [daysAgo(0, 3), daysAgo(1, 3), daysAgo(2, 4), daysAgo(3, 4)];
    expect(summarizeMood(buildMoodTrend(tie, NOW, "UTC"))).toBe(
      "Okay and Good showed up about equally often in the last 4 weeks.",
    );
  });
});

describe("MoodTrend", () => {
  it("shows the gentle prompt, not a summary, with fewer than three check-ins", () => {
    render(<MoodTrend historicalCheckins={[daysAgo(0, 3), daysAgo(1, 4)]} now={NOW} timeZone="UTC" />);
    expect(screen.getByTestId("mood-trend-summary")).toHaveTextContent(
      "Check in a few more days to see a pattern.",
    );
    expect(screen.queryByText(/Most days/)).toBeNull();
  });

  it("shows the summary, the plain 7-day average and a text table of the days", () => {
    const rows = [daysAgo(0, 4), daysAgo(1, 3), daysAgo(2, 3), daysAgo(3, 3), daysAgo(10, 2)];
    render(<MoodTrend historicalCheckins={rows} now={NOW} timeZone="UTC" />);
    expect(screen.getByTestId("mood-trend-summary")).toHaveTextContent("Most days in the last 4 weeks you felt Okay.");
    expect(screen.getByText(/7-day average: 3\.3 of 5/)).toBeInTheDocument();
    const table = screen.getByRole("table", { name: /Daily mood for the last 28 days/ });
    expect(within(table).getAllByRole("row")).toHaveLength(1 + rows.length);
    expect(screen.getByRole("img", { name: /5 check-ins/ })).toBeInTheDocument();
  });

  it("draws no chart when there are no check-ins at all", () => {
    render(<MoodTrend historicalCheckins={[]} now={NOW} timeZone="UTC" />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByTestId("mood-trend-summary")).toBeInTheDocument();
  });
});
