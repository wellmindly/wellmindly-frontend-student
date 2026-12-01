import { useEffect, useRef, useState } from "react";
import { WellbeingChart } from "./WellbeingChart";
import { TodayCard, NextStep, MoodMosaic, WeekStrip } from "./overview";
import { formatFullDate } from "../../lib/format";
import { scrollToElement } from "../../lib/a11y";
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
}: OverviewTabProps) {
  const [showTrends, setShowTrends] = useState(false);
  const opened = useRef(false);

  /* `latestResult` is already the server's own screening filter (students.ts
     `screeningResults`: the title contains "check-in" or "phq-9", or the category
     is Self-check / Wellbeing / Clinical / Depression), and none of the five
     unscored Discover quizzes match it, so a two-minute Values sort cannot make
     the next-step card claim a check-in the student never took. */
  const latestCheckinResult = resultsData?.latestResult ?? null;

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
        <TodayCard dailyMood={dailyMood} onDailyCheckin={onDailyCheckin} />
        <NextStep
          dailyMood={dailyMood}
          latestResult={latestCheckinResult}
          onStartScreening={onStartScreening}
          onBookSession={onBookSession}
        />
      </div>

      <div className="lg:col-span-5">
        <WeekStrip
          historicalCheckins={historicalCheckins}
          open={showTrends}
          onToggle={() => setShowTrends((v) => !v)}
          controlsId={TRENDS_ID}
        />
      </div>

      {showTrends && (
        <div
          id={TRENDS_ID}
          className="space-y-4 lg:col-span-12 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0"
        >
          <WellbeingChart timeline={resultsData?.timeline} onViewDetails={onViewAssessments} />
          <MoodMosaic historicalCheckins={historicalCheckins} onRequestCheckin={onRequestCheckin} />
        </div>
      )}
    </div>
  );
}
