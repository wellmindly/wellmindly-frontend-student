import { MOODS, type MoodRating } from "./mood";
import type { DailyCheckinRow } from "../types/student";

/** Days shown on the mood line, today included. */
export const TREND_DAYS = 28;
/** Fewer check-ins than this and a pattern would be a guess. */
export const MIN_CHECKINS_FOR_SUMMARY = 3;

export interface TrendDay {
  /** Calendar day in the student's time zone, "2026-11-30". */
  key: string;
  /** Local midday of that day, safe to format with toLocale*. */
  date: Date;
  /** 1-5, or null when the student did not check in that day. */
  rating: number | null;
}

export interface MoodTrend {
  days: TrendDay[];
  /** Days with a check-in. */
  count: number;
  /** Mean of the last seven days that have a check-in, or null if none. */
  weekAverage: number | null;
  weekCount: number;
  /** Count per rating 1..5 across the window. */
  tally: Record<MoodRating, number>;
}

function keyFormatter(timeZone?: string) {
  // en-CA formats as YYYY-MM-DD. Fall back to the runtime zone if the name is bad.
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
}

/**
 * Build the last 28 days in the student's own time zone. The server stores UTC
 * instants, so a 23:30 check-in in Kolkata belongs to that local day, not the
 * UTC one. If a day has several rows, the latest wins (it is the one the student
 * meant). Days without a check-in stay null: nothing is filled in or averaged over.
 */
export function buildMoodTrend(
  rows: DailyCheckinRow[],
  now: Date = new Date(),
  timeZone?: string,
): MoodTrend {
  const fmt = keyFormatter(timeZone);
  const keyOf = (d: Date) => fmt.format(d);

  const byDay = new Map<string, number>();
  const sorted = [...rows].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  for (const r of sorted) {
    const t = new Date(r.createdAt);
    if (Number.isNaN(t.getTime()) || !Number.isFinite(r.rating)) continue;
    byDay.set(keyOf(t), r.rating);
  }

  const [y, m, d] = keyOf(now).split("-").map(Number);
  const days: TrendDay[] = [];
  for (let i = TREND_DAYS - 1; i >= 0; i--) {
    // Calendar arithmetic in UTC so DST never skips or repeats a day.
    const u = new Date(Date.UTC(y, m - 1, d - i, 12));
    const key = u.toISOString().slice(0, 10);
    days.push({
      key,
      date: new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), 12),
      rating: byDay.get(key) ?? null,
    });
  }

  const tally = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<MoodRating, number>;
  let count = 0;
  for (const day of days) {
    if (day.rating == null) continue;
    count++;
    const r = Math.min(5, Math.max(1, Math.round(day.rating))) as MoodRating;
    tally[r]++;
  }

  const week = days.slice(-7).filter((x) => x.rating != null);
  const weekAverage = week.length
    ? week.reduce((s, x) => s + (x.rating as number), 0) / week.length
    : null;

  return { days, count, weekAverage, weekCount: week.length, tally };
}

/** Runs of consecutive check-in days; a missing day always breaks the run. */
export function checkinRuns(days: TrendDay[]): { index: number; rating: number }[][] {
  const runs: { index: number; rating: number }[][] = [];
  let cur: { index: number; rating: number }[] = [];
  days.forEach((d, index) => {
    if (d.rating == null) {
      if (cur.length) runs.push(cur);
      cur = [];
    } else {
      cur.push({ index, rating: d.rating });
    }
  });
  if (cur.length) runs.push(cur);
  return runs;
}

/**
 * One neutral sentence about the window, or null when there is too little to say.
 * Counts only; it never ranks a day or tells the student what to feel.
 */
export function summarizeMood(trend: MoodTrend): string | null {
  if (trend.count < MIN_CHECKINS_FOR_SUMMARY) return null;
  const entries = MOODS.map((mood) => ({ label: mood.label, n: trend.tally[mood.rating] }));
  const top = Math.max(...entries.map((e) => e.n));
  const leaders = entries.filter((e) => e.n === top);
  if (leaders.length > 1) {
    const names = leaders.map((l) => l.label);
    const joined =
      names.length === 2
        ? `${names[0]} and ${names[1]}`
        : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    return `${joined} showed up about equally often in the last 4 weeks.`;
  }
  const leader = leaders[0];
  return top * 2 > trend.count
    ? `Most days in the last 4 weeks you felt ${leader.label}.`
    : `${leader.label} was the mood you logged most in the last 4 weeks.`;
}

/** "3.4" for display. */
export function formatAverage(value: number): string {
  return value.toFixed(1);
}
