import { Link } from "react-router-dom";
import { Card, Button } from "../../ui";
import { ClipboardList, CalendarCheck } from "lucide-react";
import { capitalize, countWord, formatRelative } from "../../../lib/format";
import { TESTS } from "../../discover/types";
import { TAB_LABELS } from "../navLabels";
import type { LatestResult } from "../../../types/student";
import { useNow } from "../../../hooks/useNow";

export interface NextStepProps {
  dailyMood: number | null;
  latestResult: LatestResult | null;
  onStartScreening: () => void;
  onBookSession: () => void;
  /** Opens My sessions; the low-day card's button when a session is booked. */
  onOpenSessions?: () => void;
  /** A session is already booked: the card points to it instead of booking. */
  hasUpcomingSession?: boolean;
}

// Suggest a fresh check-in after 14 days so the trend stays current.
const STALE_AFTER_DAYS = 14;

// Counted from the quiz itself, so the copy cannot drift from the questions.
const CHECKIN_QUESTIONS = countWord(TESTS.checkin.items?.length ?? 0);

export interface NextAction {
  title: string;
  support: string;
  cta: string;
  kind: "talk" | "checkin";
  /** "talk" only: a session is already booked, so the button opens My sessions. */
  booked?: boolean;
}

/**
 * Picks the single next-best action, or null. Null is a real answer: if nothing
 * is due the card does not render, rather than saying "you're up to date".
 * Only offered once today's mood is logged, so the hero stays the one ask.
 */
export function pickNextAction(
  dailyMood: number | null,
  latestResult: LatestResult | null,
  now: number,
  hasUpcomingSession = false,
): NextAction | null {
  if (dailyMood === null) return null;

  if (dailyMood <= 2) {
    // Already booked: the card stays (it carries the Crisis helplines link,
    // which desktop Home has nowhere else in the content), but it points to
    // the session instead of asking the student to book again.
    if (hasUpcomingSession) {
      return {
        kind: "talk",
        booked: true,
        title: "Want to talk it through?",
        support: "You have a session booked. You'll find it in My sessions.",
        cta: "See your session",
      };
    }
    return {
      kind: "talk",
      title: "Want to talk it through?",
      support: "Pick a time with a counselor. You get a meeting link once it's confirmed.",
      cta: "Book a session",
    };
  }
  if (latestResult === null) {
    return {
      kind: "checkin",
      title: `Take the ${TAB_LABELS.checkin.toLowerCase()}`,
      support: `${capitalize(CHECKIN_QUESTIONS)} short questions, about two minutes. It gives your trends something to follow.`,
      cta: "Start",
    };
  }
  const age = now - new Date(latestResult.date).getTime();
  if (age > STALE_AFTER_DAYS * 864e5) {
    return {
      kind: "checkin",
      title: `Time for a fresh ${TAB_LABELS.checkin.toLowerCase()}?`,
      support: `Your last result was ${formatRelative(latestResult.date)}. Two minutes, ${CHECKIN_QUESTIONS} questions.`,
      cta: "Start",
    };
  }
  return null;
}

export function NextStep({
  dailyMood,
  latestResult,
  onStartScreening,
  onBookSession,
  onOpenSessions,
  hasUpcomingSession = false,
}: NextStepProps) {
  const now = useNow(5 * 60_000);
  const action = pickNextAction(dailyMood, latestResult, now, hasUpcomingSession);
  if (!action) return null;

  const Icon = action.kind === "talk" ? CalendarCheck : ClipboardList;

  return (
    <section aria-labelledby="next-step-heading">
      <Card padding="sm" tone={action.kind === "talk" ? "teal" : "default"}>
        <div className="flex items-center gap-3.5">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              action.kind === "talk" ? "bg-teal-100 text-teal-700" : "bg-plum-100 text-plum"
            }`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="next-step-heading" className="text-base font-bold leading-snug text-ink-900">
              {action.title}
            </h2>
            <p className="mt-0.5 text-sm leading-snug text-ink-600">{action.support}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:gap-4">
          <Button
            variant="primary"
            size="md"
            className="w-full sm:w-auto"
            onClick={
              action.kind === "checkin"
                ? onStartScreening
                : action.booked && onOpenSessions
                  ? onOpenSessions
                  : onBookSession
            }
          >
            {action.cta}
          </Button>
          {action.kind === "talk" && (
            // Desktop Home has no Help pill, so on a hard day the helplines are one
            // tap away here. Quiet text link, not a second button.
            <Link
              to="/crisis"
              className="inline-flex min-h-11 items-center justify-center text-sm font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
            >
              Crisis helplines
            </Link>
          )}
        </div>
      </Card>
    </section>
  );
}
