import { cn } from "../../lib/cn";
import { splitExpertise } from "../../lib/expertise";

/**
 * A counselor's areas of expertise as chips. On cards, `max` keeps the first few
 * and adds a "+N more" chip; every chip is one line at the same height (a long
 * label is cut with an ellipsis and kept whole in its title), so cards in a row
 * line up. Without `max` (the bio sheet) every label is shown in full.
 */
export function ExpertiseChips({
  labels,
  max,
  className,
}: {
  labels: string[];
  max?: number;
  className?: string;
}) {
  if (labels.length === 0) return null;
  const { shown, more } = max === undefined ? { shown: labels, more: 0 } : splitExpertise(labels, max);
  const compact = max !== undefined;
  const chip = compact
    ? "inline-block h-6 max-w-full truncate rounded-full px-2.5 text-2xs font-semibold leading-6"
    : "rounded-lg border border-plum-100 bg-plum-50 px-3 py-1 text-xs font-semibold text-plum-700";

  return (
    <ul aria-label={compact ? "Areas of expertise" : undefined} className={cn("flex flex-wrap gap-1.5", className)}>
      {shown.map((label) => (
        <li key={label} title={compact ? label : undefined} className={cn(chip, compact && "bg-ink-100 text-ink-700")}>
          {label}
        </li>
      ))}
      {more > 0 && (
        <li className={cn(chip, "shrink-0 border border-ink-200 bg-card text-ink-600")}>
          +{more} more<span className="sr-only"> {more === 1 ? "area" : "areas"}</span>
        </li>
      )}
    </ul>
  );
}
