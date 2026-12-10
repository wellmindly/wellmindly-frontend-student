import { useState } from "react";
import { BrainCircuit, CalendarHeart, MessageSquare, Sparkles, X } from "lucide-react";
import { Card, IconButton } from "../../ui";

export const START_HERE_KEY = "wm-home-intro-dismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(START_HERE_KEY) === "1";
  } catch {
    return false;
  }
}

const ROWS = [
  { icon: CalendarHeart, name: "Daily mood", text: "one tap a day, see your week fill in." },
  { icon: BrainCircuit, name: "Quizzes", text: "2-minute self-reflection, private to you." },
  { icon: Sparkles, name: "Write", text: "write it out, get a calm reply." },
  { icon: MessageSquare, name: "Talk", text: "anonymous notes from other students." },
] as const;

/**
 * First-run orientation: what each part of the app is, in one line each.
 * Shown only to a student with no mood logged and no results yet; closing it
 * is remembered on this device, and it never comes back after the first mood.
 */
export function StartHere({ show }: { show: boolean }) {
  const [dismissed, setDismissed] = useState(readDismissed);
  if (!show || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(START_HERE_KEY, "1");
    } catch {
      // Storage blocked: it stays closed for this visit.
    }
  };

  return (
    <section aria-labelledby="start-here-heading">
      <Card padding="sm" tone="primary" className="sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <h2 id="start-here-heading" className="pt-2 text-base font-bold text-ink-900">
            Start here
          </h2>
          <IconButton label="Close Start here" size="sm" variant="ghost" icon={<X />} onClick={dismiss} />
        </div>
        <ul className="mt-1 space-y-2.5">
          {ROWS.map(({ icon: Icon, name, text }) => (
            <li key={name} className="flex items-start gap-3 text-sm leading-snug text-ink-700">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-card text-plum-600"
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="pt-1.5">
                <b className="font-semibold text-ink-900">{name}:</b> {text}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
