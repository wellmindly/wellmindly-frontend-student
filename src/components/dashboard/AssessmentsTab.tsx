import { motion } from "framer-motion";
import { ClipboardList, ChevronRight, Sparkles } from "lucide-react";
import {
  bandForResult,
  chartableCheckins,
  displayQuizTitle,
  displayClassification,
  hasRealScore,
  displayMaxScore,
  isWellbeingCheckin,
} from "../../lib/wellbeing";
import { countWord, formatDayMonth } from "../../lib/format";
import type { ResultsData, TimelinePoint } from "../../types/student";
import { ActionCard, Button, Card, EmptyState, ErrorState, SkeletonCard } from "../ui";
import type { LoadStatus } from "../../lib/loadStatus";
import { TESTS } from "../discover/types";
import { BandStrip } from "./report/BandStrip";
import { WellbeingChart } from "./WellbeingChart";

// Counted from the quiz, so "five-question" cannot drift from the questions.
const WELLBEING_QUESTIONS = countWord(TESTS.phq9.items?.length ?? 0);

interface AssessmentsTabProps {
  resultsData: ResultsData | null;
  setSelectedReport: (report: TimelinePoint) => void;
  historyPage: number;
  setHistoryPage: (page: number) => void;
  onExploreDiscover: () => void;
  onStartScreening: () => void;
  /** Whether the results request has finished. Failed must not read as "no check-ins yet". */
  resultsStatus?: LoadStatus;
  onRetry?: () => void;
}

export function AssessmentsTab({
  resultsData,
  setSelectedReport,
  historyPage,
  setHistoryPage,
  onExploreDiscover,
  onStartScreening,
  resultsStatus = "ready",
  onRetry,
}: AssessmentsTabProps) {
  const latestResult = resultsData?.latestResult;
  // `maxScore` is a non-nullable column, so the old
  // `?? (quizTitle.includes("PHQ-9") ? 15 : 27)` fallback could never
  // legitimately fire - it existed only to paper over a second, five-question
  // instrument mislabelled "PHQ-9". See lib/wellbeing.ts.
  const latestMaxScore = latestResult
    ? displayMaxScore(latestResult.quizTitle, latestResult.maxScore)
    : 0;
  const latestScore = latestResult?.score ?? 0;

  // The five unscored Discover quizzes submit a placeholder overallScore of 100
  // against a denominator taken from their Quiz row, so this card rendered a
  // Strength & shadow run as "100 / 40" - a score above its own maximum, with the
  // bar below animating to 250% of its track. See hasRealScore in lib/wellbeing.ts.
  const showLatestScore = hasRealScore(
    latestResult?.quizTitle,
    latestScore,
    latestMaxScore
  );

  const pct = showLatestScore ? latestScore / latestMaxScore : 0;
  // Wellbeing check-in: a higher total means more hard days, so it gets the
  // band strip instead of a bar that fills up as things get heavier.
  const latestIsWellbeing = isWellbeingCheckin(latestResult?.quizTitle);


  return (
    <div className="space-y-8 animate-fade-in">
      {/* One way in to the Wellbeing check-in at a time: the empty state, or the
          latest-result card once there is one. The header button duplicated them. */}
      <div className="mb-6">
        <h2 className="font-display text-2xl font-semibold text-ink-900 sm:text-3xl">My results</h2>
        <p className="mt-1 text-sm text-ink-500">Your recent check-ins and quizzes.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Report Card / Empty state */}
        <div className="lg:col-span-2 space-y-6">
          {resultsStatus === "loading" ? (
            <div aria-busy="true" className="space-y-6">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : resultsStatus === "error" ? (
            <ErrorState
              title="We couldn't load your results"
              description="Your results are safe. Check your connection and try again."
              onRetry={onRetry}
            />
          ) : !resultsData || !resultsData.latestResult ? (
            <EmptyState
              icon={<ClipboardList className="h-8 w-8" />}
              title="No check-ins yet"
              description={`Take the ${WELLBEING_QUESTIONS}-question wellbeing check-in to start tracking how your weeks are going. It's a reflection tool, not a diagnosis.`}
              action={{ label: "Take the wellbeing check-in", onClick: onStartScreening }}
            />
          ) : (
            <>
              {/* Latest result: one calm card. What it suggests comes first in
                  words, the number second; no "Evaluated" chip or watermark.
                  Solid tints (not /opacity colours) so it renders on older
                  Android WebViews too. */}
              <div className="rounded-3xl border border-ink-200/70 bg-card p-5 shadow-sm sm:p-7">
                <p className="text-xs font-medium text-ink-500">
                  Latest · {displayQuizTitle(resultsData.latestResult.quizTitle)} ·{" "}
                  {new Date(resultsData.latestResult.date).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </p>
                <p className="mt-2 font-display text-2xl font-semibold leading-tight text-plum-700 sm:text-3xl">
                  {displayClassification(
                    resultsData.latestResult.quizTitle,
                    resultsData.latestResult.classification,
                    latestScore
                  )}
                </p>
                {showLatestScore && latestIsWellbeing && (
                  <BandStrip
                    className="mt-5"
                    band={bandForResult(latestScore, resultsData.latestResult.classification)}
                  />
                )}
                {showLatestScore && !latestIsWellbeing && (
                  <div className="mt-5">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-ink-600">Score</span>
                      <span className="font-semibold text-ink-900">
                        {latestScore}
                        <span className="font-normal text-ink-500"> / {latestMaxScore}</span>
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-plum-100">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct * 100}%` }}
                        transition={{ duration: 0.8, delay: 0.1 }}
                        className="h-full rounded-full bg-plum-500"
                      />
                    </div>
                  </div>
                )}
                <p className="mt-4 text-xs leading-relaxed text-ink-500">
                  A reflection, not a diagnosis. Tap any result below to open it.
                </p>
                {/* Retaking lives here once there is a result; before that the
                    empty state is the way in. */}
                <Button variant="secondary" size="sm" className="mt-4" onClick={onStartScreening}>
                  Take the wellbeing check-in
                </Button>
              </div>
            </>
          )}

          {/* Moved here from Home: one point is not a line, so it waits for two. */}
          {resultsStatus === "ready" && chartableCheckins(resultsData?.timeline).length > 1 && (
            <WellbeingChart timeline={resultsData?.timeline} />
          )}

          {/* History: a plain list of tappable rows, no card around them, and
              no section at all until there is something in it. */}
          {resultsStatus === "ready" && resultsData?.timeline && resultsData.timeline.length > 0 && (
            <section aria-labelledby="history-heading">
              <h3 id="history-heading" className="mb-3 font-display text-lg font-semibold text-ink-900">
                History
              </h3>
              {(() => {
                const itemsPerPage = 5;
                const reversedTimeline = [...resultsData.timeline].reverse();
                const totalPages = Math.ceil(reversedTimeline.length / itemsPerPage);
                const validPage = Math.min(Math.max(1, historyPage), totalPages || 1);
                const paginatedTimeline = reversedTimeline.slice(
                  (validPage - 1) * itemsPerPage,
                  validPage * itemsPerPage
                );

                return (
                  <>
                    <ul className="space-y-2">
                      {paginatedTimeline.map((report) => {
                        // Same reason as the card above: the unscored quizzes in
                        // this history print a placeholder over a denominator
                        // that was never theirs.
                        const max = displayMaxScore(report.quizTitle, report.maxScore);
                        const showScore = hasRealScore(report.quizTitle, report.score, max);
                        return (
                          <li key={report.id}>
                            <ActionCard
                              padding="sm"
                              onClick={() => setSelectedReport(report)}
                              className="group flex items-center gap-3.5"
                            >
                              <span
                                aria-hidden="true"
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-plum-100 text-plum-600"
                              >
                                <ClipboardList className="h-5 w-5" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-semibold leading-snug text-ink-900">
                                  {displayQuizTitle(report.quizTitle)}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-ink-500">
                                  {formatDayMonth(report.date)} ·{" "}
                                  {displayClassification(report.quizTitle, report.classification, report.score)}
                                </span>
                              </span>
                              {showScore && (
                                <span className="shrink-0 text-right">
                                  <span className="text-base font-bold text-ink-800">{report.score}</span>
                                  <span className="text-xs font-semibold text-ink-500">/{max}</span>
                                </span>
                              )}
                              <ChevronRight
                                className="h-4 w-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                                aria-hidden="true"
                              />
                            </ActionCard>
                          </li>
                        );
                      })}
                    </ul>

                    {totalPages > 1 && (
                      <div className="mt-4 flex items-center justify-between">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={validPage === 1}
                          onClick={() => setHistoryPage(validPage - 1)}
                        >
                          Previous
                        </Button>
                        <span className="text-xs font-bold text-ink-500">
                          Page {validPage} of {totalPages}
                        </span>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={validPage === totalPages}
                          onClick={() => setHistoryPage(validPage + 1)}
                        >
                          Next
                        </Button>
                      </div>
                    )}
                  </>
                );
              })()}
            </section>
          )}
        </div>

        {/* More quizzes: a normal card in the app's voice, not a gradient banner. */}
        <div>
          <Card padding="md">
            <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-ink-900">
              <Sparkles className="h-5 w-5 text-plum-500" aria-hidden="true" /> More quizzes
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
              Strengths, values and personality. Two minutes each.
            </p>
            <Button
              variant="secondary"
              fullWidth
              className="mt-4"
              trailingIcon={<ChevronRight className="h-4 w-4" />}
              onClick={onExploreDiscover}
            >
              Browse quizzes
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
