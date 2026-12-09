import { ExternalLink, PhoneCall } from "lucide-react";

/** International helpline directory shown for countries without a listed helpline. */
export const HELPLINE_DIRECTORY_URL = "https://findahelpline.com/";

interface UnlistedCountryNoticeProps {
  country: string;
  /** Countries that do have helplines, offered as one-tap alternatives. */
  alternatives: string[];
  onPick: (country: string) => void;
}

/**
 * Shown when the selected country has no helpline entries. Says so plainly (no silent
 * switch to another country's list), gives the one thing that always applies (the local
 * emergency number), points to an international directory, and offers the countries we do list.
 */
export function UnlistedCountryNotice({ country, alternatives, onPick }: UnlistedCountryNoticeProps) {
  return (
    <section
      aria-labelledby="unlisted-country-title"
      className="rounded-2xl border border-ink-200/70 bg-card p-6 space-y-5"
    >
      <h3 id="unlisted-country-title" className="text-lg font-display font-bold text-ink-900">
        We don't have a listed helpline for {country} yet
      </h3>

      <div className="flex gap-3 rounded-xl bg-coral-50 p-4 text-sm leading-relaxed text-ink-800">
        <PhoneCall className="mt-0.5 h-5 w-5 shrink-0 text-coral-700" aria-hidden="true" />
        <p>
          <strong>If you are in immediate danger, call your local emergency number now.</strong> If you
          are not sure what it is, dialing 112 from a mobile phone reaches emergency services in many
          countries. You can also ask someone near you to help make the call.
        </p>
      </div>

      <p className="text-sm leading-relaxed text-ink-700">
        To find a helpline where you are, use this international directory of free, confidential
        helplines. It is run by another organization.
      </p>
      <a
        href={HELPLINE_DIRECTORY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-plum-600 px-5 text-sm font-semibold text-plum-50 hover:bg-plum-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
      >
        Find a helpline (findahelpline.com)
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">opens in a new tab</span>
      </a>

      {alternatives.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-ink-700">Or see helplines for another country:</p>
          <ul className="flex flex-wrap gap-2 list-none p-0 m-0">
            {alternatives.map((c) => (
              <li key={c}>
                <button
                  type="button"
                  onClick={() => onPick(c)}
                  className="min-h-11 cursor-pointer rounded-full border border-ink-200 bg-paper px-4 text-sm font-semibold text-ink-800 hover:border-plum-400 hover:text-plum-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
                >
                  {c}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
