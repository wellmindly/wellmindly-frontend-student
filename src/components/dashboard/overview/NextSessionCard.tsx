import { useEffect, useRef, useState } from "react";
import { CalendarCheck, ChevronRight, Video } from "lucide-react";
import { Card, Skeleton, buttonClasses } from "../../ui";
import { useServerNow } from "../../../hooks/useServerNow";
import { noteServerTime, serverNow } from "../../../lib/serverClock";
import { expectNextSession, rememberNextSession } from "../../../lib/nextSessionHint";
import api from "../../../services/api";
import { formatWhen } from "../../booking/time";
import { canJoinSession, pickNextSession, safeMeetingUrl } from "../../booking/upcoming";
import type { BookedSession } from "../../booking/types";

export interface NextSessionCardProps {
  /** Opens the Sessions tab, which lands on My sessions while one is booked. */
  onOpenSessions: () => void;
  /** Told whether an upcoming session exists, once the list has loaded and
   *  whenever that changes (a session ends). A failed load reports false: with
   *  nothing known, Home offers booking rather than trusting an old hint. */
  onUpcomingChange?: (hasUpcoming: boolean) => void;
}

/**
 * The student's next booked session, in one compact line, or nothing. It is
 * quiet on purpose: on a failed request or with no upcoming session the card
 * is simply absent (Home never says "no sessions"). While loading it holds a
 * skeleton of the same size only when the last load had a session
 * (lib/nextSessionHint), so Home does not jump either way. The Join link comes
 * from the backend and only shows near the start time, the same rule as My
 * sessions.
 */
export function NextSessionCard({ onOpenSessions, onUpcomingChange }: NextSessionCardProps) {
  const [sessions, setSessions] = useState<BookedSession[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [reserve] = useState(expectNextSession);
  const now = useServerNow(30_000);
  // The fetch runs once; read the latest callback from a ref, not a stale closure.
  const onUpcomingChangeRef = useRef(onUpcomingChange);
  useEffect(() => {
    onUpcomingChangeRef.current = onUpcomingChange;
  });

  useEffect(() => {
    let cancelled = false;
    api
      .get("/v1/students/sessions/me")
      .then((res) => {
        if (cancelled) return;
        noteServerTime(res.data?.meta);
        if (res.data?.success && Array.isArray(res.data.data)) {
          setSessions(res.data.data);
          rememberNextSession(pickNextSession(res.data.data, serverNow()) !== null);
        }
      })
      .catch(() => {
        // Not worth an error on Home: My sessions has its own retry.
        if (!cancelled) onUpcomingChangeRef.current?.(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const next = sessions ? pickNextSession(sessions, now) : null;
  const hasUpcoming = next !== null;
  const loaded = sessions !== null;
  useEffect(() => {
    if (loaded) onUpcomingChange?.(hasUpcoming);
  }, [loaded, hasUpcoming, onUpcomingChange]);
  if (!next) return loading && reserve ? <NextSessionSkeleton /> : null;

  // First and last name, the same as My sessions: a first name alone can be
  // ambiguous (or, for a test account, read as "with QA").
  const fullName = [next.counselor?.user?.firstName, next.counselor?.user?.lastName]
    .map((part) => part?.trim() ?? "")
    .filter(Boolean)
    .join(" ");
  const who = fullName ? `with ${fullName}` : "with your counselor";
  const when = formatWhen(next.startTime);
  const joinable = canJoinSession(next, now);
  const pending = next.status === "PENDING";

  return (
    <section aria-labelledby="next-session-heading">
      <Card padding="sm" tone="teal">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenSessions}
            className="active-press flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border-none bg-transparent p-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span id="next-session-heading" className="block text-2xs font-bold uppercase tracking-wide text-teal-700">
                Next session
              </span>
              <span className="block break-words text-sm font-semibold leading-snug text-ink-900">
                {when} {who}
              </span>
              {pending && <span className="block text-2xs text-ink-600">Waiting for confirmation</span>}
            </span>
            {!joinable && <ChevronRight className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />}
          </button>
          {joinable && (
            <a
              href={safeMeetingUrl(next.meetingLink) ?? undefined}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses("primary", "sm")}
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              Join
            </a>
          )}
        </div>
      </Card>
    </section>
  );
}

/** Same box as the loaded card (padding, icon, two lines), so it swaps in place. */
function NextSessionSkeleton() {
  return (
    <div aria-busy="true" data-testid="next-session-skeleton">
      <Card padding="sm" tone="teal">
        <div className="flex min-h-11 items-center gap-3">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-4 w-48 max-w-full" />
          </span>
        </div>
      </Card>
      <span className="sr-only">Loading your next session</span>
    </div>
  );
}
