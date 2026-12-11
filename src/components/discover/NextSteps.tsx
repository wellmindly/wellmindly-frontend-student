import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, MessageCircle, PenLine } from "lucide-react";
import { trackEvent } from "../../lib/analytics";

type Feature = "writemindly" | "talkmindly" | "sessionbooking";

interface Service {
  id: Feature;
  title: string;
  line: string;
  chip: string;
  icon: React.ReactNode;
  /** Solid tints, not /opacity colours, so older Android WebViews render them. */
  tile: string;
  ring: string;
}

const SERVICES: Record<Feature, Service> = {
  writemindly: {
    id: "writemindly",
    title: "WriteMindly",
    line: "Get it out of your head. Write it down and the AI helps you make sense of it.",
    chip: "Private · AI reflection",
    icon: <PenLine className="h-5 w-5" aria-hidden="true" />,
    tile: "bg-plum-50 text-plum-700",
    ring: "hover:border-plum-300 focus-visible:border-plum-400",
  },
  talkmindly: {
    id: "talkmindly",
    title: "TalkMindly",
    line: "Post anonymously and see you're not the only one feeling this way.",
    chip: "Anonymous · Students like you",
    icon: <MessageCircle className="h-5 w-5" aria-hidden="true" />,
    tile: "bg-teal-50 text-teal-700",
    ring: "hover:border-teal-300 focus-visible:border-teal-400",
  },
  sessionbooking: {
    id: "sessionbooking",
    title: "Talk to a counselor",
    line: "Book a 1-on-1 session with a real counselor, at a time that works for you.",
    chip: "1-on-1 · Confidential",
    icon: <CalendarDays className="h-5 w-5" aria-hidden="true" />,
    tile: "bg-coral-50 text-coral-700",
    ring: "hover:border-coral-300 focus-visible:border-coral-400",
  },
};

/**
 * One thing to do after a result, not three. Lowest-band results lead with a
 * counselor; everything else with WriteMindly. The other services are one tap
 * away in the bottom bar, so listing them here as well only made the page long.
 */
export function NextSteps({
  supportFirst,
  onOpen,
}: {
  supportFirst: boolean;
  onOpen: (feature: Feature) => void;
}) {
  const id: Feature = supportFirst ? "sessionbooking" : "writemindly";
  const s = SERVICES[id];

  return (
    <section className="no-print" aria-labelledby="next-steps-title">
      <h4 id="next-steps-title" className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-500">
        {supportFirst ? "You don't have to carry this alone" : "A next step"}
      </h4>
      <button
        type="button"
        onClick={() => {
          // No params: which step is shown depends on the result (a counselor
          // for the lowest bands), so naming it would signal a low result in GA.
          trackEvent("result_next_step");
          onOpen(id);
        }}
        className={`group flex w-full items-center gap-3 rounded-2xl border border-ink-200 bg-card p-3.5 text-left shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 ${s.ring}`}
      >
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${s.tile}`}>
          {s.icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink-900">{s.title}</span>
          <span className="mt-0.5 block text-sm leading-snug text-ink-600">{s.line}</span>
        </span>
        <ArrowRight
          className="h-4 w-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </button>
      <p className="mt-2.5 px-1 text-sm text-ink-600">
        {supportFirst ? "Want more ideas and places to turn? " : "Want more to read? "}
        <Link
          to={supportFirst ? "/resources#res-help" : "/resources"}
          className="font-semibold text-plum-700 underline underline-offset-2 hover:text-plum-800"
        >
          {supportFirst ? "Student resources: get help" : "Student resources"}
        </Link>
      </p>
    </section>
  );
}
