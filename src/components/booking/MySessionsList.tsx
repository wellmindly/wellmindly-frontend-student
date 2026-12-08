import { Calendar as CalendarIcon, Check, Star, Video } from "lucide-react";
import { Avatar, Badge, Button, ErrorState, Skeleton, buttonClasses } from "../ui";
import { useNow } from "../../hooks/useNow";
import { formatWhen, zoneLabel } from "./time";
import { canJoinSession, inJoinWindow, safeMeetingUrl } from "./upcoming";
import type { BookedSession } from "./types";

export interface MySessionsListProps {
  loadingMySessions: boolean;
  loadError?: boolean;
  onRetry?: () => void;
  mySessions: BookedSession[];
  onOpenFeedback: (session: BookedSession) => void;
  onOpenCancel: (session: BookedSession) => void;
  cancelStatusMessage: string | null;
  /** Empty state action: back to the Book tab. */
  onBook: () => void;
}

const MIN = 60 * 1000;

/* ============================================================================
   MySessionsList
   ----------------------------------------------------------------------------
   Two short groups of one-line rows: what is coming, and what has been. Each
   row ends in exactly one state - Join, a note about when Join opens, Feedback,
   or Cancelled - so a student can tell at a glance what to do next.
   ========================================================================= */

export function MySessionsList({
  loadingMySessions,
  loadError = false,
  onRetry,
  mySessions,
  onOpenFeedback,
  onOpenCancel,
  cancelStatusMessage,
  onBook,
}: MySessionsListProps) {
  // Join/cancel/feedback windows depend on the clock, so tick it.
  const now = useNow(30_000);

  const rows = mySessions.map((session) => {
    const start = new Date(session.startTime).getTime();
    const end = session.endTime ? new Date(session.endTime).getTime() : start + 60 * MIN;
    const cancelled =
      session.status === "CANCELLED_BY_STUDENT" || session.status === "CANCELLED_BY_COUNSELOR";
    const completed = session.status === "COMPLETED";
    const confirmed = session.status === "CONFIRMED";
    const upcoming = start > now;
    const diffMinutes = Math.floor((start - now) / MIN);
    const canJoin = canJoinSession(session, now) && !cancelled;
    /* The window is open but the backend has sent no link (null or empty): say so
       instead of showing a Join button that goes nowhere. */
    const linkMissing = !canJoin && !cancelled && inJoinWindow(session, now);
    /* A session that has not happened yet cannot be rated: those scores feed the
       counselor's public rating. */
    const canGiveFeedback = !session.studentFeedback && !cancelled && now >= end;
    return {
      session,
      start,
      cancelled,
      confirmed,
      upcoming,
      canJoin,
      linkMissing,
      canGiveFeedback,
      canCancel: !cancelled && !completed && upcoming && diffMinutes >= 30,
      tooCloseToCancel: !cancelled && !completed && upcoming && diffMinutes < 30,
      isCurrent: !cancelled && (upcoming || canJoin || linkMissing),
    };
  });

  const upcomingRows = rows.filter((r) => r.isCurrent).sort((a, b) => a.start - b.start);
  const pastRows = rows.filter((r) => !r.isCurrent).sort((a, b) => b.start - a.start);

  const renderRow = (r: (typeof rows)[number]) => {
    const { session } = r;
    const first = session.counselor?.user?.firstName ?? "";
    const last = session.counselor?.user?.lastName ?? "";
    const name = `${first} ${last}`.trim() || "Your counselor";
    return (
      <li
        key={session.id}
        className="flex items-start gap-3 rounded-2xl border border-ink-200/80 bg-card px-3 py-2.5"
      >
        <Avatar name={name} size="sm" className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold text-ink-900">{name}</p>
          <p className="text-xs text-ink-600">{formatWhen(session.startTime)}</p>
          {r.confirmed && !r.cancelled && !r.canJoin && !r.linkMissing && r.upcoming && (
            <p className="text-2xs text-ink-500">Join opens 10 minutes before</p>
          )}
          {r.tooCloseToCancel && !r.canJoin && (
            <p className="text-2xs text-ink-500">Too close to cancel online</p>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          {r.cancelled && <Badge tone="neutral">Cancelled</Badge>}

          {r.canJoin && (
            <a
              href={safeMeetingUrl(session.meetingLink) ?? undefined}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses("primary", "sm")}
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              Join
            </a>
          )}

          {r.linkMissing && <span className="text-2xs text-ink-500">Link not ready yet</span>}

          {r.canGiveFeedback && (
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={<Star className="h-4 w-4" />}
              onClick={() => onOpenFeedback(session)}
            >
              Feedback
            </Button>
          )}

          {!r.cancelled && !r.upcoming && !r.canJoin && session.studentFeedback && (
            <span className="inline-flex items-center gap-1 text-2xs font-semibold text-sage-700">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Feedback sent
            </span>
          )}

          {r.canCancel && (
            <Button variant="ghost" size="sm" onClick={() => onOpenCancel(session)}>
              Cancel
            </Button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <p className="text-2xs text-ink-500">Times shown in your time zone ({zoneLabel()}).</p>
      <p role="status" aria-live="polite" className="min-h-0 text-xs font-medium text-ink-600 empty:hidden">
        {cancelStatusMessage}
      </p>

      {loadingMySessions ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[4.25rem] rounded-2xl" />
          ))}
        </div>
      ) : loadError ? (
        <ErrorState
          title="We couldn't load your sessions"
          description="Your bookings are safe. Check your connection and try again."
          onRetry={onRetry}
        />
      ) : mySessions.length === 0 ? (
        <div className="space-y-3 py-10 text-center">
          <CalendarIcon className="mx-auto h-9 w-9 text-ink-300" aria-hidden="true" />
          <h3 className="text-sm font-bold text-ink-800">No sessions yet</h3>
          <p className="mx-auto max-w-xs text-xs text-ink-500">
            When you book a time with a counselor, it will show up here.
          </p>
          <Button size="sm" onClick={onBook}>
            Book a time
          </Button>
        </div>
      ) : (
        <>
          {upcomingRows.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-2xs font-bold uppercase tracking-wide text-ink-500">Upcoming</h2>
              <ul className="space-y-2">{upcomingRows.map(renderRow)}</ul>
            </section>
          )}
          {pastRows.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-2xs font-bold uppercase tracking-wide text-ink-500">Past and cancelled</h2>
              <ul className="space-y-2">{pastRows.map(renderRow)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
