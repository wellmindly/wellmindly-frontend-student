import { cn } from "../../lib/cn";

export interface DateStripProps {
  days: Array<{ iso: string; dayName: string; dayNum: string; fullLabel?: string }>;
  selectedDate: string;
  onSelectDate: (dateIso: string) => void;
}

/**
 * Two weeks as a single snap rail. Each day is a fixed 56px-wide pill so the
 * rail scrolls in even steps. There is no separate date field: it repeated the
 * rail and cost a whole row on a phone.
 */
export function DateStrip({ days, selectedDate, onSelectDate }: DateStripProps) {
  return (
    <div
      role="group"
      aria-label="Date"
      className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 no-scrollbar snap-rail"
    >
      {days.map((day) => {
        const isSelected = selectedDate === day.iso;
        return (
          <button
            key={day.iso}
            type="button"
            onClick={() => onSelectDate(day.iso)}
            aria-pressed={isSelected}
            aria-label={day.fullLabel || `${day.dayName} ${day.dayNum}`}
            className={cn(
              "active-press flex min-h-[3.25rem] w-14 shrink-0 cursor-pointer flex-col items-center justify-center rounded-2xl border",
              "text-center transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
              isSelected
                ? "border-ink-900 bg-ink-900 text-ink-50"
                : "border-ink-200/80 bg-card text-ink-700 hover:border-ink-300 hover:bg-paper",
            )}
          >
            <span className="text-xs font-medium opacity-80">{day.dayName}</span>
            <span className="text-base font-bold leading-tight">{day.dayNum}</span>
          </button>
        );
      })}
    </div>
  );
}
