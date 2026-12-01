import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Card, Button, ErrorState, Skeleton } from "../../ui";
import type { LoadStatus } from "../../../lib/loadStatus";
import { MoodFace } from "../../ui/MoodFace";
import { MOODS, moodByRating } from "../../../lib/mood";
import { spring } from "../../../lib/motion";
import { cn } from "../../../lib/cn";
import { hapticTap, hapticSuccess } from "../../../lib/native";

export interface TodayCardProps {
  dailyMood: number | null;
  onDailyCheckin: (rating: number) => void;
  /** Whether today's mood has loaded. Not-loaded must never look like not-checked-in. */
  status?: LoadStatus;
  onRetry?: () => void;
}

/**
 * The one hero on Home. Not checked in: the five faces, inline. Checked in:
 * today's mood, a single line about it, and a way to change it.
 */
export function TodayCard({ dailyMood, onDailyCheckin, status = "ready", onRetry }: TodayCardProps) {
  const [editing, setEditing] = useState(false);

  if (status === "loading") {
    return (
      <section aria-label="Today" aria-busy="true">
        <Card padding="sm" className="sm:p-6">
          <Skeleton className="h-5 w-40" />
          <div className="mt-4 grid grid-cols-5 gap-1 sm:gap-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex flex-col items-center gap-2 py-2">
                <Skeleton circle className="h-11 w-11" />
                <Skeleton className="h-3 w-8" />
              </div>
            ))}
          </div>
        </Card>
      </section>
    );
  }

  if (status === "error") {
    return (
      <section aria-label="Today">
        <Card padding="sm" className="sm:p-6">
          <ErrorState
            className="py-4"
            title="We couldn't load today's check-in"
            onRetry={onRetry}
          />
        </Card>
      </section>
    );
  }


  const currentMood = dailyMood !== null ? moodByRating(dailyMood) : null;
  const showSummary = currentMood !== null && !editing;

  return (
    <section aria-labelledby="today-heading">
      <Card padding="sm" className="sm:p-6">
        {showSummary && currentMood ? (
          <div>
            <div className="flex items-center gap-3.5">
              <span
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl",
                  currentMood.soft,
                  currentMood.text,
                )}
              >
                <MoodFace rating={currentMood.rating} className="h-8 w-8" />
              </span>

              <h2 id="today-heading" className="min-w-0 flex-1 text-base font-bold text-ink-900">
                Today: {currentMood.label}
              </h2>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  hapticTap();
                  setEditing(true);
                }}
              >
                Change
              </Button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-ink-600">{currentMood.affirmation.message}</p>
            {currentMood.rating <= 2 && (
              <Link
                to="/crisis"
                className="mt-2 inline-block text-sm font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum"
              >
                Talk to someone now
              </Link>
            )}
          </div>
        ) : (
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="today-heading" className="text-base font-bold text-ink-900">
                How are you feeling?
              </h2>
              {editing && (
                <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1 sm:gap-3">
              {MOODS.map((mood) => (
                <motion.button
                  key={mood.rating}
                  type="button"
                  onClick={() => {
                    hapticSuccess();
                    onDailyCheckin(mood.rating);
                    setEditing(false);
                  }}
                  aria-label={`${mood.label} - ${mood.summary.toLowerCase()}`}
                  whileTap={{ scale: 0.94 }}
                  transition={spring.snappy}
                  className={cn(
                    "flex min-h-[5rem] min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5",
                    "rounded-2xl px-0 py-2 transition-colors hover:bg-ink-50",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-full sm:h-14 sm:w-14",
                      mood.soft,
                      mood.text,
                    )}
                  >
                    <MoodFace rating={mood.rating} className="h-7 w-7 sm:h-9 sm:w-9" />
                  </span>
                  <span className="text-xs font-semibold text-ink-600">{mood.label}</span>
                </motion.button>
              ))}
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}
