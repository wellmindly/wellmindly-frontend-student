import { MOODS, moodByRating } from "../../../lib/mood";
import { dayKey } from "../../../lib/format";
import { cn } from "../../../lib/cn";
import { ChevronDown } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { spring } from "../../../lib/motion";
import { Card, ErrorState, Skeleton } from "../../ui";
import type { LoadStatus } from "../../../lib/loadStatus";
import type { DailyCheckinRow } from "../../../types/student";

export interface WeekStripProps {
  historicalCheckins: DailyCheckinRow[];
  /** Whether the trends section below is open. */
  open: boolean;
  onToggle: () => void;
  controlsId: string;
  status?: LoadStatus;
  onRetry?: () => void;
  /**
   * Today's mood as the Home card knows it. Wins over the fetched rows for
   * today, so the dot fills the moment the student taps a face instead of
   * after the check-ins request comes back.
   */
  todayRating?: number | null;
}

/** Last row for a day wins: it is the rating the student meant. `todayRating`, when set, wins for today. */
export function lastSevenDays(rows: DailyCheckinRow[], today: Date = new Date(), todayRating: number | null = null) {
  const byDay = new Map<string, DailyCheckinRow>();
  for (const c of rows) byDay.set(dayKey(c.createdAt), c);
  const days: { date: Date; key: string; rating: number | null }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = dayKey(d);
    days.push({ date: d, key, rating: (i === 0 ? todayRating : null) ?? byDay.get(key)?.rating ?? null });
  }
  return days;
}

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "narrow" });
const WEEKDAY_LONG = new Intl.DateTimeFormat("en-US", { weekday: "long" });

/**
 * A quiet seven-day strip. The whole card is one button that opens the trends
 * section, so there is a single obvious tap and no tiny per-day targets.
 */
export function WeekStrip({
  historicalCheckins,
  open,
  onToggle,
  controlsId,
  status = "ready",
  onRetry,
  todayRating = null,
}: WeekStripProps) {
  const reduceMotion = useReducedMotion();
  if (status === "loading") {
    return (
      <section aria-label="This week" aria-busy="true">
        <Card padding="sm" className="sm:p-5">
          <Skeleton className="h-5 w-24" />
          <div className="mt-3 grid grid-cols-7 gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="flex flex-col items-center gap-1.5">
                <Skeleton circle className="h-8 w-8 sm:h-9 sm:w-9" />
                <Skeleton className="h-3 w-3" />
              </div>
            ))}
          </div>
        </Card>
      </section>
    );
  }
  if (status === "error") {
    return (
      <section aria-label="This week">
        <Card padding="sm" className="sm:p-5">
          <ErrorState className="py-4" title="We couldn't load your week" onRetry={onRetry} />
        </Card>
      </section>
    );
  }
  const days = lastSevenDays(historicalCheckins, new Date(), todayRating);
  // A count, not a streak: no flame, nothing lost by missing a day.
  const logged = days.filter((d) => d.rating !== null).length;
  const summary = days
    .map((d) => `${WEEKDAY_LONG.format(d.date)} ${d.rating ? moodByRating(d.rating).label : "not logged"}`)
    .join(", ");
  const todayKey = days[days.length - 1].key;

  return (
    <section aria-labelledby="week-heading">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={controlsId}
        className={cn(
          "active-press block w-full cursor-pointer rounded-2xl border border-ink-200/70 bg-card p-4 text-left shadow-xs sm:p-5",
          "transition-colors hover:bg-ink-50/60",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
        )}
      >
        <span className="flex min-h-6 items-center justify-between">
          <span id="week-heading" className="text-base font-bold text-ink-900">
            This week
          </span>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-plum-700">
            {open ? "Hide trends" : "See trends"}
            <ChevronDown
              className={cn("h-4 w-4 transition-transform motion-reduce:transition-none", open && "rotate-180")}
              aria-hidden="true"
            />
          </span>
        </span>

        <span className="sr-only">{summary}</span>

        <span className="mt-3 grid grid-cols-7 gap-1" aria-hidden="true">
          {days.map((d) => {
            const mood = d.rating ? MOODS.find((m) => m.rating === d.rating) : undefined;
            return (
              <span key={d.key} className="flex flex-col items-center gap-1.5">
                {mood ? (
                  <motion.span
                    // Keyed on the rating so a new or changed mood for today pops in.
                    key={`${d.key}-${mood.rating}`}
                    initial={reduceMotion || d.key !== todayKey ? false : { scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={spring.bouncy}
                    className="h-8 w-8 rounded-full sm:h-9 sm:w-9"
                    style={{ backgroundColor: mood.color }}
                  />
                ) : (
                  <span
                    className={cn(
                      "h-8 w-8 rounded-full border border-dashed border-ink-300 sm:h-9 sm:w-9",
                      d.key === todayKey && "border-plum-400",
                    )}
                  />
                )}
                <span
                  className={cn(
                    "text-xs font-semibold",
                    d.key === todayKey ? "text-ink-900" : "text-ink-500",
                  )}
                >
                  {WEEKDAY.format(d.date)}
                </span>
              </span>
            );
          })}
        </span>

        {/* The colours had no key outside "See trends". Decorative here: the
            sr-only summary above already names each day's mood. */}
        <span className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1" aria-hidden="true">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {MOODS.map((m) => (
              <span key={m.rating} className="inline-flex items-center gap-1 text-2xs font-medium text-ink-500">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} />
                {m.label}
              </span>
            ))}
          </span>
          <span className="text-2xs font-medium text-ink-500">
            {logged} of 7 days logged
          </span>
        </span>
      </button>
    </section>
  );
}
