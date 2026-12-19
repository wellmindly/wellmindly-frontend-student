import type { BookedSession } from "./types";

const MIN = 60 * 1000;

/** Join opens this long before the start. */
export const JOIN_OPENS_MINUTES = 10;

const sessionEnd = (s: BookedSession, start: number) =>
  s.endTime ? new Date(s.endTime).getTime() : start + 60 * MIN;

/**
 * Whether the room is worth opening right now. Nothing on the API moves a
 * finished session out of CONFIRMED, so the clock decides: the room opens 10
 * minutes early and stays open half an hour past the end, so an overrunning
 * session never loses its link. Needs a link from the backend.
 */
export function canJoinSession(s: BookedSession, now: number): boolean {
  return !!safeMeetingUrl(s.meetingLink) && inJoinWindow(s, now);
}

/**
 * The meeting link as an absolute https URL, or null. The link comes from the
 * API and is put straight into an <a href>, so anything else (javascript:,
 * data:, http:, relative paths) is refused and the session shows
 * "Link not ready yet" instead of a Join button.
 */
export function safeMeetingUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** A confirmed session inside its join window, whether or not a link exists yet. */
export function inJoinWindow(s: BookedSession, now: number): boolean {
  const start = new Date(s.startTime).getTime();
  if (Number.isNaN(start) || s.status !== "CONFIRMED") return false;
  return now >= start - JOIN_OPENS_MINUTES * MIN && now <= sessionEnd(s, start) + 30 * MIN;
}

/** Cancelled by either side (CANCELLED_BY_STUDENT, CANCELLED_BY_COUNSELOR). */
export function isCancelledSession(s: BookedSession): boolean {
  return typeof s.status === "string" && s.status.startsWith("CANCELLED");
}

/** Booked (confirmed or awaiting confirmation) and not over yet. */
export function isUpcomingSession(s: BookedSession, now: number): boolean {
  if (s.status !== "CONFIRMED" && s.status !== "PENDING") return false;
  const start = new Date(s.startTime).getTime();
  if (Number.isNaN(start)) return false;
  return start > now || canJoinSession(s, now);
}

/** The soonest upcoming session, or null. */
export function pickNextSession(sessions: BookedSession[], now: number): BookedSession | null {
  let best: BookedSession | null = null;
  for (const s of sessions) {
    if (!isUpcomingSession(s, now)) continue;
    if (!best || new Date(s.startTime).getTime() < new Date(best.startTime).getTime()) best = s;
  }
  return best;
}
