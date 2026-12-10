import { useState } from "react";
import { Card, ErrorState, SegmentedControl, Skeleton } from "../../ui";
import { formatDayMonth, formatFullDate } from "../../../lib/format";
import { MOODS, moodByRating } from "../../../lib/mood";
import {
  buildMoodTrend,
  checkinRuns,
  formatAverage,
  monotonePath,
  SHORT_TREND_DAYS,
  summarizeMood,
  TREND_DAYS,
} from "../../../lib/moodTrend";
import type { LoadStatus } from "../../../lib/loadStatus";
import type { DailyCheckinRow } from "../../../types/student";

export interface MoodTrendProps {
  historicalCheckins: DailyCheckinRow[];
  status?: LoadStatus;
  onRetry?: () => void;
  /** Injected by tests; defaults to now and the browser's zone. */
  now?: Date;
  timeZone?: string;
}

type Range = "14" | "28";

const VB_W = 1000;
const VB_H = 200;
/** Ratings 1..5 spread over the height; 1 sits on the baseline, 5 on the top line. */
const yFor = (rating: number) => VB_H - ((rating - 1) / 4) * VB_H;

export function MoodTrend({
  historicalCheckins,
  status = "ready",
  onRetry,
  now,
  timeZone,
}: MoodTrendProps) {
  // Two weeks first: with a few check-ins, 28 days squeezed them into the
  // right third of the axis. The longer view is one tap away.
  const [range, setRange] = useState<Range>("14");
  const windowDays = range === "28" ? TREND_DAYS : SHORT_TREND_DAYS;
  const trend = buildMoodTrend(historicalCheckins, now ?? new Date(), timeZone, windowDays);
  const n = trend.days.length;
  const xFor = (i: number) => (i / (n - 1)) * VB_W;
  // Days with a check-in only. Consecutive days are joined by a smooth line;
  // a gap is bridged by a faint dashed line so a missing day never reads as a reading.
  const runs = checkinRuns(trend.days).map((run) =>
    run.map((p) => ({ index: p.index, x: xFor(p.index), y: yFor(p.rating) })),
  );
  const bridges = runs.slice(1).map((run, k) => {
    const from = runs[k][runs[k].length - 1];
    return { key: `${from.index}-${run[0].index}`, from, to: run[0] };
  });
  const summary = summarizeMood(trend);
  const logged = trend.days.filter((d) => d.rating != null);
  const step = Math.round((n - 1) / 3);
  const tickIdx = [0, step, 2 * step, n - 1];

  const first = trend.days[0].date;
  const last = trend.days[n - 1].date;
  const average =
    trend.weekAverage != null ? moodByRating(trend.weekAverage) : null;

  return (
    <section aria-labelledby="mood-trend-heading">
      <Card padding="sm" className="sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="mood-trend-heading" className="text-base font-bold text-ink-900">
              Daily mood
            </h2>
            <p className="mt-0.5 text-sm text-ink-600">
              Your own 1 to 5 mood each day. Days without a check-in have no dot.
            </p>
          </div>
          {status === "ready" && (
            <SegmentedControl<Range>
              label="Days shown"
              size="sm"
              value={range}
              onChange={setRange}
              options={[
                { value: "14", label: "14 days" },
                { value: "28", label: "28 days" },
              ]}
            />
          )}
        </div>

        {status === "loading" ? (
          <div className="mt-3" aria-busy="true">
            <Skeleton className="h-40 w-full" />
          </div>
        ) : status === "error" ? (
          <ErrorState className="py-6" title="We couldn't load your daily mood" onRetry={onRetry} />
        ) : (
          <>
            {trend.weekAverage != null && average && (
              <p className="mt-3 text-sm font-semibold text-ink-900">
                7-day average: {formatAverage(trend.weekAverage)} of 5{" "}
                <span className="font-normal text-ink-600">
                  (about {average.label}, from {trend.weekCount}{" "}
                  {trend.weekCount === 1 ? "check-in" : "check-ins"})
                </span>
              </p>
            )}

            <p className="mt-1 text-sm text-ink-700" data-testid="mood-trend-summary">
              {summary ?? "Check in a few more days to see a pattern."}
            </p>

            {trend.count > 0 && (
              <>
                <div className="relative mt-4 h-44 w-full pl-12 pb-6 pr-3">
                  <div className="absolute bottom-6 left-0 top-0 flex flex-col justify-between text-2xs font-bold text-ink-500">
                    {[...MOODS].reverse().map((m) => (
                      <span key={m.rating}>{m.label}</span>
                    ))}
                  </div>

                  <div className="absolute inset-0 bottom-6 left-12 right-3">
                    <svg
                      viewBox={`0 0 ${VB_W} ${VB_H}`}
                      preserveAspectRatio="none"
                      role="img"
                      aria-label={`Daily mood from ${formatDayMonth(first)} to ${formatDayMonth(last)}: ${trend.count} check-ins.${
                        summary ? ` ${summary}` : ""
                      } A table of the days follows.`}
                      className="h-full w-full"
                    >
                      {[1, 2, 3, 4, 5].map((r) => (
                        <line
                          key={r}
                          x1="0"
                          x2={VB_W}
                          y1={yFor(r)}
                          y2={yFor(r)}
                          vectorEffect="non-scaling-stroke"
                          className={r === 1 ? "stroke-ink-300" : "stroke-ink-100"}
                          strokeWidth="1"
                        />
                      ))}
                      {bridges.map((b) => (
                        <line
                          key={b.key}
                          x1={b.from.x}
                          y1={b.from.y}
                          x2={b.to.x}
                          y2={b.to.y}
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeDasharray="4 5"
                          vectorEffect="non-scaling-stroke"
                          className="text-plum-300"
                        />
                      ))}
                      {runs
                        .filter((run) => run.length > 1)
                        .map((run) => (
                          <path
                            key={run[0].index}
                            d={monotonePath(run)}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            vectorEffect="non-scaling-stroke"
                            className="text-plum-600"
                          />
                        ))}
                    </svg>
                    {trend.days.map((d, i) =>
                      d.rating == null ? null : (
                        <span
                          key={d.key}
                          aria-hidden="true"
                          className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-plum-600"
                          style={{
                            left: `${(xFor(i) / VB_W) * 100}%`,
                            top: `${(yFor(d.rating) / VB_H) * 100}%`,
                          }}
                        />
                      ),
                    )}
                  </div>

                  <div className="absolute bottom-0 left-12 right-3 h-5 text-2xs font-bold text-ink-500">
                    {tickIdx.map((i, k) => (
                      <span
                        key={i}
                        className="absolute top-0 whitespace-nowrap"
                        style={{
                          left: `${(xFor(i) / VB_W) * 100}%`,
                          transform:
                            k === 0 ? "none" : k === tickIdx.length - 1 ? "translateX(-100%)" : "translateX(-50%)",
                        }}
                      >
                        {formatDayMonth(trend.days[i].date)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="sr-only">
                  <table>
                    <caption>Daily mood for the last {n} days, oldest first</caption>
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Mood</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logged.map((d) => (
                        <tr key={d.key}>
                          <td>{formatFullDate(d.date)}</td>
                          <td>
                            {moodByRating(d.rating).label}, {d.rating} of 5
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
