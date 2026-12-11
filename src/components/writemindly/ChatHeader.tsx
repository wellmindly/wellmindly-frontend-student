import { ArrowLeft, MoreHorizontal } from "lucide-react";
import { HelpPill, IconButton } from "../ui";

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
        <HelpPill label="Crisis helplines" className="mr-1 md:hidden" />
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
