import { MOODS, type MoodRating } from "./mood";
import type { DailyCheckinRow } from "../types/student";

/** Days shown on the mood line, today included. */
export const TREND_DAYS = 28;
/** The shorter window the chart opens on. */
export const SHORT_TREND_DAYS = 14;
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
  windowDays: number = TREND_DAYS,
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
  for (let i = Math.max(7, windowDays) - 1; i >= 0; i--) {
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
  const span = windowPhrase(trend.days.length);
  const entries = MOODS.map((mood) => ({ label: mood.label, n: trend.tally[mood.rating] }));
  const top = Math.max(...entries.map((e) => e.n));
  const leaders = entries.filter((e) => e.n === top);
  if (leaders.length > 1) {
    const names = leaders.map((l) => l.label);
    const joined =
      names.length === 2
        ? `${names[0]} and ${names[1]}`
        : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    return `${joined} showed up about equally often in ${span}.`;
  }
  const leader = leaders[0];
  return top * 2 > trend.count
    ? `Most days in ${span} you felt ${leader.label}.`
    : `${leader.label} was the mood you logged most in ${span}.`;
}

/** "the last 4 weeks" for 28 days, "the last 2 weeks" for 14, else "the last N days". */
export function windowPhrase(days: number): string {
  return days % 7 === 0 ? `the last ${days / 7} weeks` : `the last ${days} days`;
}

export interface ChartPoint {
  x: number;
  y: number;
}

/**
 * SVG path through the points as a monotone cubic (Fritsch-Carlson), the same
 * curve as d3's curveMonotoneX: smooth, but it never overshoots a point, so the
 * line cannot suggest a mood above Great or below Low. Points must be sorted by x.
 */
export function monotonePath(points: ChartPoint[]): string {
  const n = points.length;
  if (n === 0) return "";
  const f = (v: number) => Math.round(v * 100) / 100;
  if (n === 1) return `M ${f(points[0].x)} ${f(points[0].y)}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x);
    slope.push(dx[i] === 0 ? 0 : (points[i + 1].y - points[i].y) / dx[i]);
  }
  const tangent: number[] = new Array(n);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      tangent[i] = t * a * slope[i];
      tangent[i + 1] = t * b * slope[i];
    }
  }
  let d = `M ${f(points[0].x)} ${f(points[0].y)}`;
  for (let i = 0; i < n - 1; i++) {
    const p = points[i];
    const q = points[i + 1];
    const h = dx[i] / 3;
    d += ` C ${f(p.x + h)} ${f(p.y + tangent[i] * h)} ${f(q.x - h)} ${f(q.y - tangent[i + 1] * h)} ${f(q.x)} ${f(q.y)}`;
  }
  return d;
}

/** "3.4" for display. */
export function formatAverage(value: number): string {
  return value.toFixed(1);
}
