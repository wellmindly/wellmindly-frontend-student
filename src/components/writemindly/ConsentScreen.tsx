import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { Button } from "../ui";

interface ConsentScreenProps {
  declined: boolean;
  /** A starter was picked before consent: it is sent once they allow. */
  hasPending: boolean;
  onAllow: () => void;
  onDecline: () => void;
  onReview: () => void;
}

const crisisLinkClass =
  "font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600";

/**
 * First-run screen. The tab's own scroll region, so if a phone is short the
 * screen scrolls naturally; there is no nested clipped box.
 */
export function ConsentScreen({ declined, hasPending, onAllow, onDecline, onReview }: ConsentScreenProps) {
  // Same words and link as before; now a callout under the heading instead of a
  // loose line above it, so the screen reads heading first.
  const crisis = (
    <p className="rounded-2xl border border-coral-200 bg-coral-50 px-4 py-3 text-sm leading-relaxed text-ink-700">
      If you are in crisis or in danger right now, you don&rsquo;t need to allow anything first.{" "}
      <Link to="/crisis" className={crisisLinkClass}>
        See helplines near you
      </Link>
      .
    </p>
  );
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 pb-6 pt-4 md:pt-8">
        {declined ? (
          <div className="space-y-4">
            {crisis}
            <p className="text-base leading-relaxed text-ink-700">
              No problem. WriteMindly stays off until you allow it. Check-ins, TalkMindly and helplines work without it.
            </p>
            <Button variant="secondary" size="md" fullWidth onClick={onReview}>
              Review
            </Button>
          </div>
        ) : (
          <>
            <div>
              <ShieldCheck className="h-6 w-6 text-sage-600" aria-hidden="true" />
              <h3 className="mt-2 font-display text-xl font-semibold text-ink-900">Before you start</h3>
              <div className="mt-3">{crisis}</div>
              <p className="mt-3 text-base leading-relaxed text-ink-700">
                WriteMindly replies using <strong className="font-semibold text-ink-900">Google Gemini</strong>, an AI
                service from Google. To get a reply, the message you type and the earlier messages in this chat are
                sent to Google, which uses them to write the answer. We don&rsquo;t send your name, email or account
                details, and we don&rsquo;t save your words.
              </p>
              {hasPending && (
                <p className="mt-2 text-sm text-ink-600">Allow it and we&rsquo;ll send the message you picked.</p>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Button variant="primary" size="md" fullWidth onClick={onAllow}>
                Allow and continue
              </Button>
              <Button variant="secondary" size="md" fullWidth onClick={onDecline}>
                Not now
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
