import { useEffect, useState } from "react";
import api from "../services/api";
import { SLOW_REQUEST_TIMEOUT_MS } from "../services/requestTimeouts";

/* ============================================================================
   "Your summary" on a quiz result: a short paragraph written by the server's AI
   from the student's own answers (POST /quizzes/:resultId/insight).

   It is a nice-to-have, so every way it can fail looks the same: nothing.
   404 (older server without the route), 503 (AI off or slow), 429, a network
   error, or `available: false` (the server chose to write no AI text, e.g. for
   a heavier check-in band) all resolve to null and the section stays hidden.
   Nothing here is logged or stored: the text lives in memory for the page view.
   ========================================================================= */

export interface ResultInsight {
  summary: string;
  noticing: string[];
}

/** One request per result per page load, shared by every caller. */
const inflight = new Map<string, Promise<ResultInsight | null>>();

export function fetchResultInsight(resultId: string): Promise<ResultInsight | null> {
  const hit = inflight.get(resultId);
  if (hit) return hit;
  const p = api
    .post(`/quizzes/${encodeURIComponent(resultId)}/insight`, undefined, { timeout: SLOW_REQUEST_TIMEOUT_MS })
    .then((res): ResultInsight | null => {
      const d = res?.data;
      if (!d || d.available !== true || typeof d.summary !== "string" || !d.summary.trim()) return null;
      const noticing = Array.isArray(d.noticing)
        ? d.noticing.filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 2)
        : [];
      return { summary: d.summary.trim(), noticing };
    })
    .catch(() => null)
    .then((insight) => {
      // A failure may be a blip: let the next visit try again.
      if (!insight) inflight.delete(resultId);
      return insight;
    });
  inflight.set(resultId, p);
  return p;
}

export function clearResultInsightCache(): void {
  inflight.clear();
}

export type InsightState =
  | { status: "hidden" }
  | { status: "loading" }
  | { status: "ready"; insight: ResultInsight };

export function useResultInsight(resultId: string | null | undefined, enabled: boolean): InsightState {
  const [done, setDone] = useState<{ id: string; insight: ResultInsight | null } | null>(null);

  useEffect(() => {
    if (!enabled || !resultId) return;
    let live = true;
    fetchResultInsight(resultId).then((insight) => {
      if (live) setDone({ id: resultId, insight });
    });
    return () => {
      live = false;
    };
  }, [resultId, enabled]);

  if (!enabled || !resultId) return { status: "hidden" };
  if (!done || done.id !== resultId) return { status: "loading" };
  return done.insight ? { status: "ready", insight: done.insight } : { status: "hidden" };
}
