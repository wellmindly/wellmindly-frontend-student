/* ============================================================================
   Ranking inside a student's own profile.

   Strengths, personality traits and values are not scores out of 100. Nobody
   "passes" them, and an absolute cut-off made all-"Agree" read as twelve "real
   strengths". So every word on these results comes from where a dimension sits
   among the student's OTHER dimensions: the top third, the middle third, the
   rest. Nothing here is a deficit: the lowest third is just "gets less of your
   attention right now".

   TIE RULE (documented, deterministic):
     1. Higher score first.
     2. Equal scores keep the order the questions were asked in (the key order
        of the scores object). This only fixes the ORDER SHOWN; it never
        claims a winner. Every equal pair is flagged `tied`, and the result
        screen says "these sit level" instead of presenting a fake rank.
     3. If every dimension has the same score, the whole profile is "level":
        no ranking, no top group.
     Values (pairs) add one meaningful tie-break before step 2, see scoreValues.
   ========================================================================= */

export type Tier = "high" | "mid" | "low" | "level";

export interface RankedDim {
  name: string;
  score: number;
  /** 1-based competition rank: equal scores share the best rank (1, 1, 3). */
  rank: number;
  /** Another dimension has exactly this score. */
  tied: boolean;
  tier: Tier;
}

export function rankProfile(scores: Record<string, number>): RankedDim[] {
  const entries = Object.entries(scores)
    .filter(([, v]) => typeof v === "number" && Number.isFinite(v))
    .map(([name, score], i) => ({ name, score, i }));
  entries.sort((a, b) => b.score - a.score || a.i - b.i);
  const n = entries.length;
  const allEqual = n > 1 && entries.every((e) => e.score === entries[0].score);
  return entries.map((e) => {
    const rank = 1 + entries.filter((o) => o.score > e.score).length;
    const tied = entries.filter((o) => o.score === e.score).length > 1;
    const pos = rank - 1;
    const tier: Tier = allEqual ? "level" : pos < n / 3 ? "high" : pos < (2 * n) / 3 ? "mid" : "low";
    return { name: e.name, score: e.score, rank, tied, tier };
  });
}

/** Short word for a bar. */
export const TIER_WORD: Record<Tier, string> = {
  high: "Leans strongly",
  mid: "A steady part of you",
  low: "Gets less attention now",
  level: "Sits level",
};

/** The same idea as a phrase inside a sentence. */
export const TIER_PHRASE: Record<Tier, string> = {
  high: "leans strongly",
  mid: "a steady part of you",
  low: "gets less of your attention right now",
  level: "sits level with the rest",
};

/**
 * The group of dimensions tied with the one at the cut-off, when that tie
 * straddles the cut (some inside the top N, some outside). Null otherwise.
 */
export function levelAtCut(ranked: RankedDim[], n: number): string[] | null {
  if (ranked.length <= n || n < 1) return null;
  const edge = ranked[n - 1];
  if (!edge.tied) return null;
  const group = ranked.filter((r) => r.score === edge.score);
  const last = ranked.findIndex((r) => r.name === group[group.length - 1].name);
  return last >= n ? group.map((g) => g.name) : null;
}

export function isFullyLevel(ranked: RankedDim[]): boolean {
  return ranked.length > 1 && ranked.every((r) => r.tier === "level");
}

/* ── Values (this-or-that pairs) ──────────────────────────────────────────── */

export interface ValuesScore {
  /** value -> % of the pairs it appeared in that it was chosen, in resolved order. */
  scores: Record<string, number>;
  /** Resolved order, best first. */
  order: string[];
  /** Groups still tied after the head-to-head rule, in order. */
  levels: string[][];
}

/**
 * Count how often each value was chosen, as a % of the pairs it appeared in.
 * Ties on that count are broken head-to-head: of the tied values, the one that
 * won more of the pairs in which two tied values met. Whatever is still equal
 * is reported in `levels`, not ranked.
 */
export function scoreValues(responses: string[], pairs: { v: string }[][]): ValuesScore {
  const appeared: Record<string, number> = {};
  const chosen: Record<string, number> = {};
  const first: string[] = [];
  pairs.forEach((p) =>
    p.forEach((o) => {
      if (!(o.v in appeared)) {
        appeared[o.v] = 0;
        chosen[o.v] = 0;
        first.push(o.v);
      }
      appeared[o.v] += 1;
    }),
  );
  responses.forEach((v) => {
    if (v in chosen) chosen[v] += 1;
  });

  const h2h: Record<string, number> = Object.fromEntries(first.map((v) => [v, 0]));
  pairs.forEach((p, i) => {
    const pick = responses[i];
    const other = p.find((o) => o.v !== pick)?.v;
    if (!pick || !other || !(pick in chosen)) return;
    if (chosen[pick] === chosen[other]) h2h[pick] += 1;
  });

  const order = [...first].sort(
    (a, b) => chosen[b] - chosen[a] || h2h[b] - h2h[a] || first.indexOf(a) - first.indexOf(b),
  );
  const levels: string[][] = [];
  order.forEach((v, i) => {
    const prev = order[i - 1];
    if (prev && chosen[prev] === chosen[v] && h2h[prev] === h2h[v]) {
      const g = levels[levels.length - 1];
      if (g && g.includes(prev)) g.push(v);
      else levels.push([prev, v]);
    }
  });
  const scores: Record<string, number> = {};
  order.forEach((v) => {
    scores[v] = appeared[v] ? Math.round((chosen[v] / appeared[v]) * 100) : 0;
  });
  return { scores, order, levels };
}
