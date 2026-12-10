import { Check, ChevronRight } from "lucide-react";
import { Chip } from "../ui";
import { cn } from "../../lib/cn";
import { displayQuizTitle } from "../../lib/wellbeing";
import { DiscoverIcon } from "./DiscoverIcon";
import { TESTS, DISCOVER_TEST_ORDER, HUB_TAGLINE, loadAll } from "./types";

interface HubViewProps {
  startTest: (id: string) => void;
  goTo: (v: 'hub' | 'test' | 'result' | 'results') => void;
  /**
   * Heading level for the hub's own title. `h1` on /discover, where this is
   * the page's only heading; `h2` inside the dashboard, which renders its own
   * <h1> ("Quizzes") above this component (DiscoverTab.tsx), so the hub
   * leaves its title and intro to that page header and starts with the list.
   */
  as?: "h1" | "h2";
  /**
   * Tests already completed, when the caller knows better than this browser.
   * Signed in, results live on the server, so the dashboard passes them here;
   * the public /discover page leaves it out and reads the guest store.
   */
  doneIds?: ReadonlySet<string>;
  /** Short label of the latest result per test id, when known (server history). */
  lastResults?: Readonly<Record<string, string>>;
}

/** "Self-check · 2 min" -> "2 min". Falls back to the same ballpark the old cards promised. */
export function testDuration(tag?: string): string {
  const part = tag?.split("·").pop()?.trim();
  return part && /\d/.test(part) ? part : "~2 min";
}

/** A result label worth printing on a row: short, and not a raw enum. */
export function cleanResultLabel(label?: string | null): string | null {
  const l = label?.trim();
  if (!l || l.length > 24 || /^[A-Z0-9_]+$/.test(l)) return null;
  return l;
}

export function HubView({ startTest, goTo, as = "h1", doneIds, lastResults }: HubViewProps) {
  const all = loadAll();
  const Heading = as;
  return (
    <div className={as === "h1" ? "pt-10 sm:pt-12" : undefined}>
      {as === "h1" && (
        <header className="mb-4">
          <Heading className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            Get to know <em className="italic text-plum-500">yourself.</em>
          </Heading>
          <p className="mt-1 text-sm text-ink-soft">
            {HUB_TAGLINE}
          </p>
        </header>
      )}

      <div className="mb-3 flex flex-wrap gap-2">
        <Chip selected onClick={() => goTo("hub")}>All tests</Chip>
        <Chip onClick={() => goTo("results")}>My collection</Chip>
      </div>

      <ul className="space-y-2">
        {DISCOVER_TEST_ORDER.map((id) => {
          const t = TESTS[id];
          if (!t) return null;
          const saved = all[id];
          const done = Boolean(doneIds?.has(id) || saved?.length);
          const last = cleanResultLabel(lastResults?.[id] ?? saved?.[saved.length - 1]?.label);
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => startTest(id)}
                className={cn(
                  "group flex min-h-[72px] w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line bg-card px-3.5 py-2.5 text-left",
                  "transition-colors hover:border-plum-200 hover:bg-paper",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                  style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accentTo})` }}
                >
                  <DiscoverIcon name={t.icon} className="h-6 w-6 text-on-primary" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-base font-semibold leading-snug text-ink">
                    {displayQuizTitle(t.title)}
                  </span>
                  <span className="mt-0.5 flex items-center gap-2 text-xs font-medium text-ink-soft">
                    <span>{testDuration(t.tag)}</span>
                    {done && (
                      <span className="inline-flex min-w-0 items-center gap-1 rounded-full bg-plum-50 px-2 py-0.5 text-2xs font-semibold text-plum-700">
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{last ?? "Done"}</span>
                      </span>
                    )}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      <p className="mt-5 text-2xs font-medium leading-relaxed text-ink-soft">
        Private to you. WellMindly is a non-clinical self-reflection tool, not a medical or psychological assessment, and it doesn't diagnose anything. If something feels heavy, talking to a counsellor or someone you trust can help.
      </p>
    </div>
  );
}
