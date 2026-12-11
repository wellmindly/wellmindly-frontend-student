import { Link } from "react-router-dom";
import { LifeBuoy } from "lucide-react";
import { cn } from "../../lib/cn";

export interface HelpPillProps {
  /** Accessible name. Each screen keeps the name its tests and screen-reader users know. */
  label?: string;
  onClick?: () => void;
  className?: string;
}

/**
 * The one-tap route to /crisis on phones: a bordered coral pill reading "Help".
 * Shared so every top bar shows the same control in the same place.
 */
export function HelpPill({ label = "Help: crisis helplines", onClick, className }: HelpPillProps) {
  return (
    <Link
      to="/crisis"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5",
        "border border-coral-200 bg-coral-50 text-sm font-semibold text-coral-800",
        "transition-colors hover:bg-coral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500",
        className,
      )}
    >
      <LifeBuoy className="h-4 w-4" aria-hidden="true" />
      Help
    </Link>
  );
}
