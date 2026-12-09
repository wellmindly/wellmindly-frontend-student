import { loadAll, saveAll, type SavedResult } from "../components/discover/types";

/**
 * Bounded retry for guest Discover results that are synced to the server after
 * sign-in (useDashboard). A result is kept in the browser store until the
 * server has it, but only while there is a chance a retry can work:
 *
 * - The server rejected it as a bad request (400, 404, 413, 422): it will be
 *   rejected every time, so it is dropped. Re-queueing it made the dashboard
 *   re-send it on every load (an old result saved without every dimension is
 *   400 since the server started scoring itself).
 * - Network failure, 5xx, or a transient 401/408/429: put it back, with a
 *   try count and a not-before time that grows with each failure, and give up
 *   after MAX_SYNC_TRIES.
 */

export type SyncOutcome = "ok" | "retry" | "drop";

export const MAX_SYNC_TRIES = 5;
const BASE_BACKOFF_MS = 10 * 60 * 1000;
const MAX_BACKOFF_MS = 24 * 60 * 60 * 1000;

const PERMANENT_STATUSES = new Set([400, 404, 413, 422]);

/** "drop" for a response that will never succeed on retry, otherwise "retry". */
export function classifySyncError(err: unknown): Exclude<SyncOutcome, "ok"> {
  const status = (err as { response?: { status?: unknown } } | null)?.response?.status;
  return typeof status === "number" && PERMANENT_STATUSES.has(status) ? "drop" : "retry";
}

/** Wait before the next attempt after `tries` failures: 10 min, 20 min, 40 min, ... capped at a day. */
export function syncBackoffMs(tries: number): number {
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.max(0, tries - 1));
}

/** True when the result may be sent now (never failed, or its back-off has passed). */
export function isSyncDue(r: SavedResult, now = Date.now()): boolean {
  return !r.retryAt || r.retryAt <= now;
}

/**
 * The record to put back after a failed attempt, or null when it has used up
 * its tries and should be dropped.
 */
export function nextAttempt(r: SavedResult, now = Date.now()): SavedResult | null {
  const tries = (r.syncTries ?? 0) + 1;
  if (tries >= MAX_SYNC_TRIES) return null;
  return { ...r, syncTries: tries, retryAt: now + syncBackoffMs(tries) };
}

/** Put a result back in the guest store after a retryable failure (no-op once it has used up its tries). */
export function requeueGuestResult(quizId: string, r: SavedResult, now = Date.now()): void {
  const next = nextAttempt(r, now);
  if (!next) return;
  const all = loadAll();
  (all[quizId] ??= []).push(next);
  saveAll(all);
}
