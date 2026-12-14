import { useState } from "react";
import { MOODS, moodByRating } from "../../../lib/mood";
import { formatFullDate, dayKey } from "../../../lib/format";
import { cn } from "../../../lib/cn";
import { Card, Button, ErrorState, Skeleton } from "../../ui";
import type { LoadStatus } from "../../../lib/loadStatus";
import type { DailyCheckinRow } from "../../../types/student";

export interface MoodMosaicProps {
  historicalCheckins: DailyCheckinRow[];
  /** Opens the shared check-in sheet. The mosaic never writes a rating itself. */
  onRequestCheckin: () => void;
  status?: LoadStatus;
  onRetry?: () => void;
}

export function MoodMosaic({
  historicalCheckins,
  onRequestCheckin,
  status = "ready",
  onRetry,
}: MoodMosaicProps) {
  const [selectedTile, setSelectedTile] = useState<{
    date: Date;
    checkin: DailyCheckinRow;
  } | null>(null);

  // Last row wins: the per-day upsert landed after some duplicate days existed,
  // and the most recent rating for a day is the one the student meant.
  const byDay = new Map<string, DailyCheckinRow>();
  for (const c of historicalCheckins) byDay.set(dayKey(c.createdAt), c);

  const tiles: Date[] = [];
  const today = new Date();
  for (let i = 27; i >= 0; i--) {
    const d = new Date();
    d.setDate(today.getDate() - i);
    tiles.push(d);
  }

  const todayKeyStr = dayKey(today);
  const todayCheckin = byDay.get(todayKeyStr);
  const activeSelection =
    selectedTile ||
    (todayCheckin
      ? { date: new Date(todayCheckin.createdAt), checkin: todayCheckin }
      : null);

  const isEmpty = historicalCheckins.length === 0;

  return (
    <section aria-labelledby="mood-mosaic-heading">
      <Card padding="sm" className="sm:p-6">
        <h2 id="mood-mosaic-heading" className="text-base font-bold text-ink-900">
          Last 28 days
        </h2>

        {status === "loading" ? (
          <div className="mt-3" aria-busy="true">
            <Skeleton className="h-32 w-full max-w-md" />
          </div>
        ) : status === "error" ? (
          <ErrorState className="py-6" title="We couldn't load your last 28 days" onRetry={onRetry} />
        ) : isEmpty ? (
          <div className="mt-2">
            <p className="text-sm text-ink-600">
              Your daily moods fill in here, one square a day. Four weeks of squares is usually
              enough to see a pattern you can't feel day to day.
            </p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={onRequestCheckin}>
              Check in for today
            </Button>
          </div>
        ) : (
          <>
            <ul
              role="list"
              className="mt-3 grid max-w-md grid-cols-7 gap-1.5 sm:gap-2"
            >
              {tiles.map((d) => {
                const currentDayKey = dayKey(d);
                const checkin = byDay.get(currentDayKey);
                const isToday = currentDayKey === todayKeyStr;
                const isSelected =
                  activeSelection && dayKey(activeSelection.date) === currentDayKey;

                let style: React.CSSProperties = {};
                let className =
                  "relative flex aspect-square w-full items-center justify-center rounded-lg transition-shadow motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 ";
                let ariaLabel = "";

                if (checkin) {
                  const mood = moodByRating(checkin.rating);
                  ariaLabel = `${formatFullDate(d)}: ${mood.label}, ${mood.summary.toLowerCase()}`;
                  style = { backgroundColor: mood.color };
                  className += isSelected
                    ? "active-press cursor-pointer ring-2 ring-plum ring-offset-2"
                    : "active-press cursor-pointer";
                } else if (isToday) {
                  ariaLabel = `Today, ${formatFullDate(d)}: no check-in yet. Add one.`;
                  className += "active-press cursor-pointer border-2 border-dashed border-plum-400 bg-card";
                } else {
                  ariaLabel = `${formatFullDate(d)}: no check-in`;
                  className += "cursor-default bg-ink-100";
                }

                return (
                  <li key={currentDayKey}>
                    <button
                      type="button"
                      onClick={() =>
                        checkin
                          ? setSelectedTile({ date: d, checkin })
                          : isToday
                          ? onRequestCheckin()
                          : undefined
                      }
                      disabled={!checkin && !isToday}
                      aria-label={ariaLabel}
                      aria-pressed={checkin ? !!isSelected : undefined}
                      className={className}
                      style={style}
                    >
                      {isToday && !checkin && (
                        <span className="text-xs font-bold text-plum" aria-hidden="true">
                          +
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs font-semibold text-ink-600">
              {MOODS.map((mood) => (
                <span key={mood.rating} className="inline-flex items-center gap-1">
                  <span className={cn("h-2.5 w-2.5 rounded-full", mood.dot)} aria-hidden="true" />
                  {mood.label}
                </span>
              ))}
            </div>

            {activeSelection && (
              <p className="mt-3 text-sm text-ink-700" aria-live="polite">
                <span className="font-semibold text-ink-900">
                  {formatFullDate(activeSelection.date)}
                </span>
                {": "}
                {moodByRating(activeSelection.checkin.rating).label},{" "}
                {moodByRating(activeSelection.checkin.rating).summary.toLowerCase()}
              </p>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
