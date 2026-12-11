import { Link } from "react-router-dom";
import { useSessionHold } from "../../lib/sessionExpiry";

/**
 * Shown under a reply when the backend flags crisis phrasing. Static (no
 * animation), so it is reduced-motion safe, and it sits below the bot's reply
 * rather than replacing it.
 */
export function CrisisHelplineCard() {
  // A session that ends while this is on screen must not take it away.
  useSessionHold();
  return (
    <section
      role="region"
      aria-label="Helpline support"
      className="mt-4 rounded-2xl border border-plum-200 bg-plum-50 p-4 text-ink-800"
    >
      <p className="text-base font-semibold text-ink-900">You don't have to go through this alone.</p>
      <Link
        to="/crisis"
        className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-plum-600 px-4 text-sm font-semibold text-plum-50 transition-colors hover:bg-plum-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600"
      >
        See helplines near you
      </Link>
      <p className="mt-3 text-sm leading-relaxed text-ink-700">
        If you are in immediate danger, call your local emergency number.
      </p>
    </section>
  );
}
