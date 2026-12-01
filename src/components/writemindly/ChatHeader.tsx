import { Link } from "react-router-dom";
import { ArrowLeft, LifeBuoy, MoreHorizontal } from "lucide-react";
import { IconButton } from "../ui";

interface ChatHeaderProps {
  /** Phones only: back to the dashboard home. Omit to hide the arrow. */
  onBack?: () => void;
  /** Omit on the consent screen, where there is nothing to configure yet. */
  onMenu?: () => void;
}

/** Slim top bar: back, centred name, one menu button. Nothing else. */
export function ChatHeader({ onBack, onMenu }: ChatHeaderProps) {
  return (
    <header className="grid h-12 shrink-0 grid-cols-[5.5rem_1fr_5.5rem] px-1 items-center pt-[var(--safe-area-top)] box-content md:box-border md:pt-0">
      <div className="md:hidden">
        {onBack && (
          <IconButton label="Back to dashboard" size="sm" icon={<ArrowLeft />} onClick={onBack} />
        )}
      </div>
      <h2 className="col-start-2 text-center font-display text-base font-semibold text-ink-900">
        WriteMindly
      </h2>
      <div className="col-start-3 flex items-center justify-end">
        {/* Phones hide the dashboard's crisis strip for this screen, so help
            stays one tap away right here (tablet/desktop keep the strip). */}
        <Link
          to="/crisis"
          aria-label="Crisis helplines"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl px-2 text-sm font-semibold text-plum-700 transition-colors hover:bg-plum-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 md:hidden"
        >
          <LifeBuoy className="h-4 w-4" aria-hidden="true" />
          Help
        </Link>
        {onMenu && (
          <IconButton
            label="More options"
            size="sm"
            icon={<MoreHorizontal />}
            aria-haspopup="dialog"
            onClick={onMenu}
          />
        )}
      </div>
    </header>
  );
}
