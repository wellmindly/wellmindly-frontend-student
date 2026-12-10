import { WELLBEING_BANDS, type WellbeingBand } from "../../../lib/wellbeing";
import { cn } from "../../../lib/cn";

const FILL: Record<WellbeingBand["tone"], string> = {
  sage: "bg-sage-500",
  gold: "bg-gold-500",
  coral: "bg-coral-500",
  rose: "bg-rose-500",
};

/**
 * The four Wellbeing check-in bands as a strip, with the student's band
 * highlighted and named. Replaces a fill bar: on this instrument a higher total
 * means more hard days, so a fuller bar read as "better" when it meant the
 * opposite. Bands come from lib/wellbeing.ts.
 */
export function BandStrip({ band, className }: { band: WellbeingBand; className?: string }) {
  return (
    <div className={className}>
      <ol className="grid grid-cols-4 gap-1" aria-label={`Where this sits: ${band.label}. Bands from fewer to more hard days.`}>
        {WELLBEING_BANDS.map((b) => {
          const on = b.id === band.id;
          return (
            <li
              key={b.id}
              aria-current={on ? "true" : undefined}
              className={cn("h-2 rounded-full", on ? FILL[b.tone] : "bg-ink-100")}
            >
              <span className="sr-only">{b.label}</span>
            </li>
          );
        })}
      </ol>
      <div className="mt-1.5 flex justify-between text-2xs font-medium text-ink-500" aria-hidden="true">
        <span>Fewer hard days</span>
        <span>More hard days</span>
      </div>
    </div>
  );
}
