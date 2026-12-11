import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { PenTool, ArrowRight, MessageSquare, Users, LifeBuoy, Sparkles, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "../../../lib/cn";
import { skipEntranceAnimation } from "../../../lib/prerender";

export interface ExploreToolsSectionProps {
  onWriteMindlyClick: () => void;
  onTalkMindlyClick: () => void;
  onCoachingClick: () => void;
}

type CareOption = {
  id: "writemindly" | "talkmindly" | "blueprints";
  keyword: string;
  answer: string;
  support: string;
  eligibilityLabel?: string;
  eligibilityStyle?: string;
  dotColor?: string;
  chip: string;
  chipIcon: LucideIcon;
  cta: string;
  icon: LucideIcon;
  gradientBg: string;
  iconWrap: string;
  badgeStyle: string;
  hoverBorder: string;
  hoverShadow: string;
  accentText: string;
};

const OPTIONS: CareOption[] = [
  {
    id: "writemindly",
    keyword: "WriteMindly",
    answer: "Self-Reflection with an AI Bot",
    eligibilityLabel: "Available 24/7 · Private by Default",
    eligibilityStyle: "bg-teal-100/90 text-teal-800 border-teal-200",
    dotColor: "bg-teal-500",
    support: "Say what you're carrying to an AI companion that won't judge you. Type whatever's running in your head, reframe racing thoughts, and find clarity at your own pace.",
    chip: "Self-Reflection Bot",
    chipIcon: Sparkles,
    cta: "Chat with WriteMindly Bot",
    icon: PenTool,
    gradientBg: "bg-gradient-to-br from-teal-500/10 via-teal-50/50 to-teal-500/5",
    iconWrap: "bg-teal-100/80 text-teal-700 border-teal-200/80 shadow-xs",
    badgeStyle: "bg-teal-100 text-teal-800 border-teal-200",
    hoverBorder: "hover:border-teal-400/90 hover:ring-2 hover:ring-teal-400/20",
    hoverShadow: "hover:shadow-lg hover:shadow-teal-500/10",
    accentText: "text-teal-700 group-hover:text-teal-800",
  },
  {
    id: "talkmindly",
    keyword: "TalkMindly",
    answer: "Real Talk in Anonymous Peer Rooms",
    eligibilityLabel: "Safe Moderation · Zero Judgment",
    eligibilityStyle: "bg-plum-100/90 text-plum-800 border-plum-200",
    dotColor: "bg-plum-500",
    support: "Connect with fellow students navigating real campus challenges. Share honest thoughts under an alias, read relatable stories, and support each other in a safe space.",
    chip: "Peer Community",
    chipIcon: Users,
    cta: "Join a TalkMindly circle",
    icon: MessageSquare,
    gradientBg: "bg-gradient-to-br from-plum-500/10 via-plum-50/50 to-plum-500/5",
    iconWrap: "bg-plum-100/80 text-plum-700 border-plum-200/80 shadow-xs",
    badgeStyle: "bg-plum-100 text-plum-800 border-plum-200",
    hoverBorder: "hover:border-plum-400/90 hover:ring-2 hover:ring-plum-400/20",
    hoverShadow: "hover:shadow-lg hover:shadow-plum-500/10",
    accentText: "text-plum-700 group-hover:text-plum-800",
  },
  {
    id: "blueprints",
    keyword: "MindlyCounseling",
    answer: "Book a Session with a Trained Counselor",
    eligibilityLabel: "University students only for now",
    eligibilityStyle: "bg-coral-100/90 text-coral-800 border-coral-200",
    dotColor: "bg-coral-500",
    support: "Book a confidential 1-on-1 session with a trained student counselor from your university who listens, validates your experiences, and guides you through personal challenges.",
    chip: "Campus Counselors",
    chipIcon: Clock,
    cta: "Book 1-on-1 Peer Counseling",
    icon: Users,
    gradientBg: "bg-gradient-to-br from-coral-500/10 via-coral-50/50 to-coral-500/5",
    iconWrap: "bg-coral-100/80 text-coral-700 border-coral-200/80 shadow-xs",
    badgeStyle: "bg-coral-100 text-coral-800 border-coral-200",
    hoverBorder: "hover:border-coral-400/90 hover:ring-2 hover:ring-coral-400/20",
    hoverShadow: "hover:shadow-lg hover:shadow-coral-500/10",
    accentText: "text-coral-700 group-hover:text-coral-800",
  },
];

export function ExploreToolsSection({
  onWriteMindlyClick,
  onTalkMindlyClick,
  onCoachingClick,
}: ExploreToolsSectionProps) {
  const handlers: Record<CareOption["id"], () => void> = {
    writemindly: onWriteMindlyClick,
    talkmindly: onTalkMindlyClick,
    blueprints: onCoachingClick,
  };

  return (
    <section className="py-16 sm:py-20 border-t border-ink-200/60" id="explore-tools">
      <motion.div
        initial={skipEntranceAnimation ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14">
          <span className="text-2xs font-bold text-plum-600 uppercase tracking-widest block mb-3">
            Three ways in · Personalized Support
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-ink-900 text-balance">
            How do you want to express yourself today?
          </h2>
          <p className="text-base sm:text-lg text-ink-600 text-pretty mt-3 leading-relaxed">
            Everyone processes things differently. Three Ways In - Click on the support that fits YOU
          </p>
        </div>

        {/* 3-column card deck with appealing pastel styling */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {OPTIONS.map((o) => {
            const Icon = o.icon;
            const ChipIcon = o.chipIcon;
            return (
              <div key={o.id} id={`care-${o.id}`} className="scroll-mt-24 flex h-full">
                <button
                  type="button"
                  onClick={handlers[o.id]}
                  className={cn(
                    "group relative w-full text-left flex flex-col justify-between rounded-3xl border border-ink-200/80 p-6 sm:p-7 shadow-xs h-full",
                    "transition-all duration-200 motion-reduce:transition-none cursor-pointer",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
                    o.gradientBg,
                    o.hoverBorder,
                    o.hoverShadow,
                    "hover:-translate-y-1"
                  )}
                >
                  <div className="flex-1 flex flex-col">
                    {/* Top row: Icon + Keyword Badge */}
                    <div className="flex items-center justify-between gap-3 mb-5">
                      <span
                        className={cn(
                          "flex h-12 w-12 items-center justify-center rounded-2xl border shrink-0",
                          o.iconWrap
                        )}
                        aria-hidden="true"
                      >
                        <Icon className="h-6 w-6" />
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tracking-tight border shadow-2xs",
                          o.badgeStyle
                        )}
                      >
                        {o.keyword}
                      </span>
                    </div>

                    {/* Headline and description */}
                    <h3 className="text-lg sm:text-xl font-bold tracking-tight text-ink-900 mb-2">
                      {o.answer}
                    </h3>
                    {o.eligibilityLabel && (
                      <div className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-bold border mb-3 w-fit", o.eligibilityStyle || "bg-coral-100 text-coral-800 border-coral-200")}>
                        <span className={cn("w-1.5 h-1.5 rounded-full", o.dotColor || "bg-coral-500")} aria-hidden="true" />
                        {o.eligibilityLabel}
                      </div>
                    )}
                    <p className="text-sm text-ink-600 leading-relaxed mt-0.5">
                      {o.support}
                    </p>
                  </div>

                  {/* Bottom row: Feature chip + CTA link */}
                  <div className="mt-6 pt-4 border-t border-ink-200/40 flex flex-col gap-3">
                    <div className="flex items-center gap-1.5 text-2xs font-bold text-ink-600">
                      <ChipIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{o.chip}</span>
                    </div>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 text-sm font-bold transition-colors",
                        o.accentText
                      )}
                    >
                      <span>{o.cta}</span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>

        {/* Quiet Crisis Line */}
        <p className="mx-auto max-w-2xl mt-8 sm:mt-10 text-center">
          <Link
            to="/crisis"
            className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-danger hover:bg-danger/5 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger transition-colors"
          >
            <LifeBuoy className="h-4 w-4 shrink-0" aria-hidden="true" />
            In crisis right now? Get immediate confidential support
          </Link>
        </p>
      </motion.div>
    </section>
  );
}
