import { Link } from "react-router-dom";
import { LifeBuoy, MessageSquarePlus, ShieldCheck } from "lucide-react";
import { Sheet } from "../ui";

interface OptionsSheetProps {
  open: boolean;
  onClose: () => void;
  onNewChat: () => void;
  remainingPercent: number;
}

const rowClass =
  "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-3 text-left text-base font-semibold text-ink-800 transition-colors hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400";

export function OptionsSheet({ open, onClose, onNewChat, remainingPercent }: OptionsSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="WriteMindly options" size="sm">
      <div className="space-y-1 pb-2 text-left">
        <button type="button" className={rowClass} onClick={onNewChat}>
          <MessageSquarePlus className="h-5 w-5 text-ink-500" aria-hidden="true" />
          New chat
        </button>
        <Link to="/crisis" className={rowClass}>
          <LifeBuoy className="h-5 w-5 text-ink-500" aria-hidden="true" />
          Helplines
        </Link>

        <div className="px-3 pt-4">
          <p className="text-base font-semibold text-ink-900">Messages left today</p>
          <p className="text-sm text-ink-600">
            {remainingPercent}% left. Your full allowance returns tomorrow.
          </p>
        </div>

        <div className="px-3 pt-4">
          <p className="flex items-center gap-2 text-base font-semibold text-ink-900">
            <ShieldCheck className="h-5 w-5 text-sage-600" aria-hidden="true" />
            How your data is handled
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-600">
            What you type is sent to our AI provider, Google Gemini, so it can reply, and we do not save the words
            themselves (neither in logs nor in the database). We do save one row per message, with the date, the time
            and your account, so we can apply a daily limit. Staff can see that record and it never contains anything
            you wrote. Starting a new chat clears this screen; it does not delete those rows.
          </p>
        </div>
      </div>
    </Sheet>
  );
}
