import { Clock } from "lucide-react";
import { cn } from "../../lib/cn";
import { Button, ErrorState, Skeleton } from "../ui";
import { formatClock, localHour } from "./time";
import type { SlotOption } from "./types";

/* ============================================================================
   SlotGrid
   ----------------------------------------------------------------------------
   The shape of one day as chips, three or four to a row, in the student's own
   time zone. A chip shows only the start time: every session is the same
   length, which is said once above the grid rather than on every chip.

   Hours that have already gone by are left out - on today's date they were most
   of the list and none of them could be chosen. Times someone else has taken
   stay, greyed and struck through, because a gap tells you more than a missing
   chip does.
   ========================================================================= */

export interface SlotGridProps {
  loading: boolean;
  /** The day failed to load - distinct from a day with nothing free. */
  error?: boolean;
  onRetry?: () => void;
  slots: SlotOption[];
  selectedSlot: SlotOption | null;
  onSelectSlot: (slot: SlotOption) => void;
  /** True when the student narrowed to one counselor, so "any counselor" copy is wrong. */
  filtered: boolean;
  /** What the rest of the visible range holds, once the chosen day has nothing free. */
  emptyRange?: {
    checking: boolean;
    rangeDays: number;
    /** The counselor the times are narrowed to, or null for anyone. */
    counselorName: string | null;
    nextDay: { label: string; onGo: () => void } | null;
    /** Nothing free on any day in the range (for this counselor, when narrowed). */
    rangeEmpty: boolean;
    onAnyCounselor?: () => void;
  };
}

const PARTS = [
  { id: "morning", label: "Morning" },
  { id: "afternoon", label: "Afternoon" },
  { id: "evening", label: "Evening" },
] as const;

export function SlotGrid({
  loading,
  error = false,
  onRetry,
  slots,
  selectedSlot,
  onSelectSlot,
  filtered,
  emptyRange,
}: SlotGridProps) {
  const shown = slots.filter((s) => s.unavailableReason !== "SLOT_IN_THE_PAST");
  const openCount = shown.filter((s) => s.counselorIds.length > 0).length;

  const groups: Record<string, SlotOption[]> = { morning: [], afternoon: [], evening: [] };
  for (const slot of shown) {
    const hour = localHour(slot.startTime);
    if (hour < 12) groups.morning.push(slot);
    else if (hour < 17) groups.afternoon.push(slot);
    else groups.evening.push(slot);
  }

  if (loading) {
    return (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-live="polite" aria-busy="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-11 rounded-xl" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        className="rounded-2xl border border-ink-200/80 bg-paper py-8"
        title="We couldn't load times for this date"
        description="Check your connection and try again."
        onRetry={onRetry}
      />
    );
  }

  if (openCount === 0) {
    const weeks = emptyRange ? Math.round(emptyRange.rangeDays / 7) : 2;
    const span = `the next ${weeks} weeks`;
    const whole = emptyRange?.rangeEmpty;
    return (
      <div
        className="space-y-2 rounded-2xl border border-ink-200/80 bg-paper p-6 text-center"
        aria-live="polite"
      >
        <Clock className="mx-auto h-6 w-6 text-ink-400" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink-800">
          {whole
            ? emptyRange?.counselorName
              ? `${emptyRange.counselorName} has no open times in ${span}`
              : `No open times in ${span}`
            : "Nothing free on this date"}
        </p>
        <p className="text-xs text-ink-600">
          {whole
            ? emptyRange?.counselorName
              ? emptyRange.onAnyCounselor
                ? "Other counselors have times. Choose Any counselor, or pick another counselor above."
                : "Try another counselor above."
              : "New times appear as counselors add them. Check again in a few days."
            : emptyRange?.checking
              ? "Looking for the next free date…"
              : emptyRange?.nextDay
                ? `The next free date is ${emptyRange.nextDay.label}.`
                : filtered
                  ? "Try another date, or choose Any counselor."
                  : "Pick another date from the row above."}
        </p>
        {!whole && emptyRange?.nextDay && (
          <Button variant="secondary" size="sm" className="mt-1" onClick={emptyRange.nextDay.onGo}>
            Show {emptyRange.nextDay.label}
          </Button>
        )}
        {whole && emptyRange?.onAnyCounselor && (
          <Button variant="secondary" size="sm" className="mt-1" onClick={emptyRange.onAnyCounselor}>
            Any counselor
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {PARTS.map((part) => {
        const list = groups[part.id];
        if (list.length === 0) return null;
        return (
          <div key={part.id} className="space-y-1.5">
            <h3 className="text-2xs font-bold uppercase tracking-wide text-ink-500">{part.label}</h3>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
              {list.map((slot) => {
                const time = formatClock(slot.startTime);
                const count = slot.counselorIds.length;
                const isOpen = count > 0;
                const isSelected = selectedSlot?.startTime === slot.startTime;
                const closedLabel =
                  slot.unavailableReason === "BLOCKED_BY_COUNSELOR" ? "not offered" : "fully booked";

                return (
                  <button
                    key={slot.startTime}
                    type="button"
                    disabled={!isOpen}
                    onClick={() => onSelectSlot(slot)}
                    aria-pressed={isSelected}
                    aria-label={
                      isOpen
                        ? `${time}, ${count} ${count === 1 ? "counselor" : "counselors"} free`
                        : `${time}, ${closedLabel}`
                    }
                    className={cn(
                      "active-press flex min-h-11 items-center justify-center rounded-xl border px-2 text-sm font-semibold transition-colors",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
                      !isOpen
                        ? "cursor-not-allowed border-ink-200 bg-ink-50 text-ink-400 line-through"
                        : isSelected
                          ? "cursor-pointer border-plum-600 bg-plum-600 text-plum-50 shadow-sm"
                          : "cursor-pointer border-ink-200/80 bg-card text-ink-800 hover:border-plum-300 hover:bg-plum-50",
                    )}
                  >
                    {time}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
