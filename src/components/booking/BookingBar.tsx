import { cn } from "../../lib/cn";
import { Button } from "../ui";
import { formatWhen } from "./time";
import type { SlotOption } from "./types";

/* ============================================================================
   BookingBar
   ----------------------------------------------------------------------------
   Appears the moment a time is picked and stays pinned above the mobile bottom
   nav while the student scrolls the day: what they chose, who with, and one
   button. Booking is then one tap here and one tap in the confirmation sheet.
   ========================================================================= */

export interface BookingBarProps {
  slot: SlotOption;
  /** Who would take it: a name, or null when nobody is resolved yet. */
  counselorName: string | null;
  freeCount: number;
  anyCounselor: boolean;
  onBook: () => void;
}

export function BookingBar({ slot, counselorName, freeCount, anyCounselor, onBook }: BookingBarProps) {
  const who = counselorName
    ? anyCounselor && freeCount > 1
      ? `${counselorName} +${freeCount - 1}`
      : counselorName
    : "A counselor";

  return (
    <div
      className={cn(
        "sticky z-[var(--z-sticky)] mt-4 flex items-center gap-3 rounded-2xl border border-ink-200/70 bg-card/95 py-2 pl-4 pr-2 shadow-lg backdrop-blur-md",
        // Clears the mobile bottom nav; on lg the nav is a sidebar, so it doesn't.
        "bottom-[calc(var(--bottom-nav-height)+var(--safe-area-bottom)+0.5rem)] lg:bottom-4",
      )}
    >
      <div className="min-w-0 flex-1" aria-live="polite">
        <p className="truncate text-sm font-bold text-ink-900">{formatWhen(slot.startTime)}</p>
        <p className="truncate text-xs text-ink-600">with {who}</p>
      </div>
      <Button onClick={onBook} className="shrink-0">
        Book
      </Button>
    </div>
  );
}
