/* ============================================================================
   "Since last time" for the Discover quizzes.

   Compares this result with the student's previous result of the SAME quiz,
   using the per-dimension scores stored with each result (answers.scores) or,
   for older values rows, the stored top values. Only real stored data: if
   there is no earlier result, or nothing to compare, it says nothing.

   Wording is neutral. A dimension "went up" or "went down"; neither is better,
   and a different day gives a different picture.
   ========================================================================= */

import { levelAtCut, rankProfile } from "./rank";

export type SinceKind = "strengths" | "bigfive" | "values" | "picture";

export interface Snapshot {
  scores?: Record<string, number> | null;
  top?: string[] | null;
  /** Mood snapshot: the picked label. */
  label?: string | null;
}

/** One step on the 5-point scale is 25 points; values move in thirds. */
export const MOVE_THRESHOLD = 25;

const joinNames = (xs: string[]) =>
  xs.length <= 1 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

/**
 * The top N, split into names that are clearly inside it and the group tied at
 * the cut (some inside, some outside), using the same rule as the result screen
 * (discover/rank.ts): equal scores are level, and question order is only the
 * order shown. A tied group is never reported as "new" or "moved out".
 */
function topOf(s: Snapshot, n: number): { sure: string[]; tie: string[] } | null {
  if (s.scores && Object.keys(s.scores).length) {
    const r = rankProfile(s.scores);
    if (r.every((x) => x.tier === "level")) return null;
    const tie = levelAtCut(r, n) ?? [];
    return { sure: r.slice(0, n).map((x) => x.name).filter((x) => !tie.includes(x)), tie };
  }
  return s.top && s.top.length ? { sure: s.top.slice(0, n), tie: [] } : null;
}

export function sinceLast(kind: SinceKind, cur: Snapshot, prev: Snapshot | null | undefined): string[] {
  if (!prev) return [];
  if (kind === "picture") {
    if (!cur.label || !prev.label) return [];
    return cur.label === prev.label
      ? [`Same as last time: ${cur.label.toLowerCase()}.`]
      : [`Last time you picked ${prev.label.toLowerCase()}.`];
  }

  const n = kind === "strengths" ? 5 : 2;
  const noun = kind === "strengths" ? "top five" : kind === "bigfive" ? "top two traits" : "top two values";
  const notes: string[] = [];

  const a = topOf(cur, n);
  const b = topOf(prev, n);
  if (a && b) {
    const aAll = [...a.sure, ...a.tie];
    const bAll = [...b.sure, ...b.tie];
    const added = a.sure.filter((x) => !bAll.includes(x));
    const removed = b.sure.filter((x) => !aAll.includes(x));
    if (added.length || removed.length) {
      notes.push(
        [added.length && `New in your ${noun}: ${joinNames(added)}.`, removed.length && `Moved out: ${joinNames(removed)}.`]
          .filter(Boolean)
          .join(" "),
      );
    } else if (!a.tie.length && !b.tie.length) {
      notes.push(`Your ${noun} is the same as last time.`);
    }
  }

  if (cur.scores && prev.scores) {
    const curTop = new Set(a ? [...a.sure, ...a.tie] : []);
    const moves = Object.keys(cur.scores)
      .filter((k) => typeof prev.scores![k] === "number")
      .map((k) => ({ k, d: cur.scores![k] - prev.scores![k] }))
      .filter((m) => Math.abs(m.d) >= MOVE_THRESHOLD)
      .sort((x, y) => Number(curTop.has(y.k)) - Number(curTop.has(x.k)) || Math.abs(y.d) - Math.abs(x.d) || x.k.localeCompare(y.k));
    moves.slice(0, 2).forEach((m) => notes.push(`${m.k} went ${m.d > 0 ? "up" : "down"} since last time.`));
  }
  return notes;
}
