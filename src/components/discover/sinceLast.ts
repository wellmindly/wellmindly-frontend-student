/* ============================================================================
   "Since last time" for the Discover quizzes.

   Compares this result with the student's previous result of the SAME quiz,
   using the per-dimension scores stored with each result (answers.scores) or,
   for older values rows, the stored top values. Only real stored data: if
   there is no earlier result, or nothing to compare, it says nothing.

   Wording is neutral. A dimension "went up" or "went down"; neither is better,
   and a different day gives a different picture.
   ========================================================================= */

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

function topOf(s: Snapshot, n: number): string[] | null {
  if (s.scores && Object.keys(s.scores).length) {
    const e = Object.entries(s.scores).map(([name, v], i) => ({ name, v, i }));
    // Every dimension equal: there is no top group to compare.
    if (e.length > 1 && e.every((x) => x.v === e[0].v)) return null;
    // Score first; equal scores keep question order (key order).
    return e.sort((x, y) => y.v - x.v || x.i - y.i).slice(0, n).map((x) => x.name);
  }
  return s.top && s.top.length ? s.top.slice(0, n) : null;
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
    const added = a.filter((x) => !b.includes(x));
    const removed = b.filter((x) => !a.includes(x));
    if (!added.length && !removed.length) {
      notes.push(`Your ${noun} is the same as last time.`);
    } else {
      notes.push(`New in your ${noun}: ${joinNames(added)}. Moved out: ${joinNames(removed)}.`);
    }
  }

  if (cur.scores && prev.scores) {
    const curTop = new Set(a ?? []);
    const moves = Object.keys(cur.scores)
      .filter((k) => typeof prev.scores![k] === "number")
      .map((k) => ({ k, d: cur.scores![k] - prev.scores![k] }))
      .filter((m) => Math.abs(m.d) >= MOVE_THRESHOLD)
      .sort((x, y) => Number(curTop.has(y.k)) - Number(curTop.has(x.k)) || Math.abs(y.d) - Math.abs(x.d) || x.k.localeCompare(y.k));
    moves.slice(0, 2).forEach((m) => notes.push(`${m.k} went ${m.d > 0 ? "up" : "down"} since last time.`));
  }
  return notes;
}
