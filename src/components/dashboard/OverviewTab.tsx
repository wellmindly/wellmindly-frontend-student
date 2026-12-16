import { useEffect, useRef, useState } from "react";
import { expectNextSession } from "../../lib/nextSessionHint";
import { TodayCard, NextSessionCard, NextStep, MoodMosaic, MoodTrend, WeekStrip, MoodReflection, TodayShelf, StartHere } from "./overview";
import type { TodayShelfProps } from "./overview";
import { completedTestIds } from "../discover/types";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { formatFullDate } from "../../lib/format";
import { scrollToElement } from "../../lib/a11y";
import { Button } from "../ui";
import type { LoadStatus } from "../../lib/loadStatus";
import type { DailyCheckinRow, ResultsData } from "../../types/student";

export interface OverviewTabProps {
  greeting: string;
  firstName: string;
  dailyMood: number | null;
  historicalCheckins?: DailyCheckinRow[];
  resultsData: ResultsData | null;
  onDailyCheckin: (rating: number) => void;
  onRequestCheckin: () => void;
  onViewAssessments: () => void;
  onStartScreening: () => void;
  onBookSession: () => void;
  /** Opens the Sessions tab from the next-session card. Omitted: no card. */
  onOpenSessions?: () => void;
  /** Per-request load state. Omitted means everything has loaded. */
  moodStatus?: LoadStatus;
  checkinsStatus?: LoadStatus;
  resultsStatus?: LoadStatus;
  onRetry?: () => void;
  /** Account time zone for the mood trend; omitted means the device zone. */
  timeZone?: string;
  /** The "For today" shelf. Omitted: no shelf (the shelf needs somewhere to send the student). */
  shelf?: Omit<TodayShelfProps, "doneIds" | "className" | "onBookSession">;
}

const TRENDS_ID = "home-trends";

/**
 * Home, in order of how often it is used: a greeting, today's mood, at most one
 * suggestion, the week at a glance. History (chart and 28-day squares) sits
 * behind "See trends" so the daily screen stays short.
 */
export function OverviewTab({
  greeting,
  firstName,
  dailyMood,
  historicalCheckins = [],
  resultsData,
  onDailyCheckin,
  onRequestCheckin,
  onViewAssessments,
  onStartScreening,
  onBookSession,
  onOpenSessions,
  moodStatus = "ready",
  checkinsStatus = "ready",
  resultsStatus = "ready",
  onRetry,
  timeZone,
  shelf,
}: OverviewTabProps) {
  const [showTrends, setShowTrends] = useState(false);
  /* Whether a session is booked, from the Next session card. Until it answers,
     the last load's hint decides, so a student with a booking never sees the
     "Book a session" prompt flash up first. A failed load counts as no booking,
     so a stale hint cannot hide the booking prompt. */
  const [hasUpcomingSession, setHasUpcomingSession] = useState(
    () => Boolean(onOpenSessions) && expectNextSession(),
  );
  const opened = useRef(false);
  /* A pick made from the trends grid's popup is acknowledged right there, with
     the same reflection the Today card shows, instead of only a toast. */
  const [pickedFromTrends, setPickedFromTrends] = useState(false);

  /* `latestResult` is already the server's own screening filter (students.ts
     `screeningResults`: the title contains "check-in" or "phq-9", or the category
     is Self-check / Wellbeing / Clinical / Depression), and none of the five
     unscored Discover quizzes match it, so a two-minute Values sort cannot make
     the next-step card claim a check-in the student never took. */
  const latestCheckinResult = resultsData?.latestResult ?? null;

  // First run: nothing logged and nothing taken yet. Only decided once both
  // requests have answered, so a slow network never shows it to a regular.
  const isFirstRun =
    moodStatus === "ready" &&
    checkinsStatus === "ready" &&
    resultsStatus === "ready" &&
    dailyMood === null &&
    historicalCheckins.length === 0 &&
    !(resultsData?.timeline?.length);
  const doneIds = completedTestIds(resultsData?.timeline);
  // On a low day NextStep already leads with booking; the shelf does not repeat
  // it. With a session already booked neither offers booking.
  const shelfProps = shelf && {
    ...shelf,
    doneIds,
    onBookSession: hasUpcomingSession || (dailyMood !== null && dailyMood <= 2) ? undefined : onBookSession,
  };
  // The shelf needs to know what is already done before it suggests a quiz.
  const shelfReady = shelf && resultsStatus === "ready";
  // Tailwind's lg. One shelf in the DOM, placed by width: under the faces on
  // phones and tablets, in the right column under the week on large screens.
  const wide = useMediaQuery("(min-width: 1024px)");
  const weekShown = !(moodStatus === "error" && checkinsStatus === "error");

  useEffect(() => {
    if (showTrends && !opened.current) {
      opened.current = true;
      scrollToElement(document.getElementById(TRENDS_ID), { block: "nearest" });
    }
  }, [showTrends]);

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:space-y-0">
      <header className="lg:col-span-12">
        <h2 className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl">
          {greeting}, {firstName}
        </h2>
        <p className="text-sm text-ink-500">{formatFullDate(new Date())}</p>
      </header>

      <div className="space-y-4 lg:col-span-7">
        <TodayCard
          dailyMood={dailyMood}
          onDailyCheckin={onDailyCheckin}
          status={moodStatus}
          onRetry={onRetry}
        />
        <StartHere show={isFirstRun} />
        {onOpenSessions && (
          <NextSessionCard onOpenSessions={onOpenSessions} onUpcomingChange={setHasUpcomingSession} />
        )}
        {/* A suggestion needs both facts. Guessing from missing data would say
            "take your first check-in" to someone whose history simply did not load. */}
        {moodStatus === "ready" && resultsStatus === "ready" && (
          <NextStep
            dailyMood={dailyMood}
            latestResult={latestCheckinResult}
            onStartScreening={onStartScreening}
            onBookSession={onBookSession}
            onOpenSessions={onOpenSessions}
            hasUpcomingSession={hasUpcomingSession}
          />
        )}
        {/* Under the faces so the mood tap stays the hero. On large screens it
            moves to the right column under the week strip instead. */}
        {shelfReady && shelfProps && !(wide && weekShown) && <TodayShelf {...shelfProps} />}
      </div>

      {/* When the whole API is down one message is enough: the Today card already
          carries the Retry, so the strip would only repeat it. */}
      {!(moodStatus === "error" && checkinsStatus === "error") && (
      <div className="lg:col-span-5">
        <WeekStrip
          historicalCheckins={historicalCheckins}
          open={showTrends}
          onToggle={() => setShowTrends((v) => !v)}
          controlsId={TRENDS_ID}
          status={checkinsStatus}
          onRetry={onRetry}
          todayRating={dailyMood}
        />
        {shelfReady && shelfProps && wide && <TodayShelf {...shelfProps} className="mt-6" />}
      </div>
      )}

      {showTrends && !(moodStatus === "error" && checkinsStatus === "error" && resultsStatus === "error") && (
        <div
          id={TRENDS_ID}
          className="space-y-4 lg:col-span-12 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0"
        >
          <MoodTrend
            historicalCheckins={historicalCheckins}
            status={checkinsStatus}
            onRetry={onRetry}
            timeZone={timeZone}
          />
          <MoodMosaic
            historicalCheckins={historicalCheckins}
            onRequestCheckin={() => {
              setPickedFromTrends(true);
              onRequestCheckin();
            }}
            status={checkinsStatus}
            onRetry={onRetry}
          />
          {pickedFromTrends && dailyMood !== null && (
            <section
              aria-label="Today's reflection"
              className="rounded-2xl border border-ink-100 bg-card p-4 lg:col-span-2"
            >
              <MoodReflection rating={dailyMood} />
            </section>
          )}
          {/* Check-in scores live with the results they come from. */}
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-600 lg:col-span-2">
            Your check-in scores over time are in My results.
            <Button variant="ghost" size="sm" onClick={onViewAssessments}>
              Open My results
            </Button>
          </p>
        </div>
      )}
    </div>
  );
}
