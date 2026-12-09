import { useEffect, useRef, useState, type ReactNode } from "react";
import type React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Apple,
  ArrowUpRight,
  CalendarDays,
  Footprints,
  GlassWater,
  Heart,
  MessageCircle,
  Moon,
  PenLine,
  ShieldCheck,
  Smartphone,
  Users,
  UserRound,
  Wallet,
  Building2,
  Stethoscope,
  Phone,
  Check,
  X,
} from "lucide-react";
import { LandingHeader } from "../components/landing/LandingHeader";
import { LandingFooter } from "../components/landing/LandingFooter";
import { buttonClasses } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { config } from "../config";
import { cn } from "../lib/cn";
import { scrollToElement } from "../lib/a11y";
import { usePageMeta, PAGE_META } from "../lib/pageMeta";
import friendsArt from "../assets/resources/friends.svg";
import {
  BARRIERS,
  COMPARISONS,
  FAQS,
  HABITS,
  HELP_LADDER,
  JUMP_LINKS,
  LEARN_LINKS,
  LINES,
  SIGNS,
  STATS,
  STORIES,
  TALK_HELPFUL,
  TALK_LESS_HELPFUL,
} from "./resources/content";
import type { StoryTone } from "./resources/content";
import { BoxBreathing, Grounding, MiniQuests, MythCards, SafetyPlan, ThoughtCheck } from "./resources/tools";

/* ============================================================================
   /resources: public student resource hub (no sign-in needed).
   Content: ./resources/content.ts. Tools: ./resources/tools.tsx.
   ========================================================================= */

const HABIT_ICONS = {
  users: Users,
  heart: Heart,
  moon: Moon,
  apple: Apple,
  walk: Footprints,
  chat: MessageCircle,
  calendar: CalendarDays,
  wallet: Wallet,
  glass: GlassWater,
  phone: Smartphone,
} as const;

const STORY_TONES: Record<StoryTone, { tag: string; ring: string }> = {
  teal: { tag: "bg-teal-700 text-teal-50", ring: "border-teal-200/70" },
  plum: { tag: "bg-plum-600 text-plum-50", ring: "border-plum-200/70" },
  gold: { tag: "bg-gold-200 text-gold-900", ring: "border-gold-200/70" },
  rose: { tag: "bg-rose-700 text-rose-50", ring: "border-rose-200/70" },
};

const LADDER_ICONS = [UserRound, Building2, Stethoscope, Phone];

/** Where each support option really lives; guests sign in first and land there. */
function useSupportLinks() {
  const { isAuthenticated } = useAuth();
  const to = (target: string) => (isAuthenticated ? target : `/login?redirect=${encodeURIComponent(target)}`);
  const links = [
    config.enableWriteMindly && {
      key: "write",
      Icon: PenLine,
      title: "Reflect on your own",
      product: "WriteMindly",
      text: "Want to sort out your thoughts by yourself? Type what is on your mind to a companion that will not judge. It is open at any hour and private by default.",
      cta: "Chat with WriteMindly",
      href: to("/dashboard?tab=writemindly"),
      tone: "bg-teal-50 border-teal-200/70 hover:border-teal-300",
    },
    {
      key: "talk",
      Icon: Users,
      title: "Talk to a peer right now",
      product: "TalkMindly",
      text: "Want to hear from someone going through the same thing? Join an anonymous, moderated TalkMindly circle and say it out loud.",
      cta: "Join a TalkMindly circle",
      href: to("/dashboard?tab=talkmindly"),
      tone: "bg-plum-50 border-plum-200/70 hover:border-plum-300",
    },
    {
      key: "counselor",
      Icon: MessageCircle,
      title: "Get guidance from a human",
      product: "Human counselor",
      text: "Want to talk it through with a real person? Book a private session with a counselor who listens and helps you find your next step. University students only for now.",
      cta: "Book a human counselor",
      href: to("/dashboard?tab=sessionbooking"),
      tone: "bg-gold-50 border-gold-200/70 hover:border-gold-300",
    },
  ];
  return links.filter(Boolean) as Exclude<(typeof links)[number], false>[];
}

/**
 * Heights of the sticky site header block (crisis banner + header, which is two
 * lines tall on a 375px phone) and of the jump-link bar under it. Used to place
 * the bar and to keep section headings clear of both when a jump lands.
 */
function useStickyOffsets(barRef: React.RefObject<HTMLElement | null>) {
  const [o, setO] = useState({ top: 0, bar: 0 });
  useEffect(() => {
    const head = document.querySelector<HTMLElement>("[data-landing-sticky]");
    const bar = barRef.current;
    const measure = () =>
      setO({
        top: head ? Math.round(head.getBoundingClientRect().height) : 0,
        bar: bar ? Math.round(bar.getBoundingClientRect().height) : 0,
      });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    if (head) ro.observe(head);
    if (bar) ro.observe(bar);
    return () => ro.disconnect();
  }, [barRef]);
  return o;
}

function Section({
  id,
  kicker,
  title,
  sub,
  alt,
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  sub?: string;
  alt?: boolean;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={cn("scroll-mt-[var(--res-offset,10rem)] py-14 sm:py-16", alt && "bg-ink-50/50")}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="text-xs font-bold uppercase tracking-wider text-teal-700">{kicker}</p>
        <h2 id={`${id}-h`} className="mt-1 font-display text-2xl font-bold text-ink-900 sm:text-3xl text-balance">
          {title}
        </h2>
        {sub && <p className="mt-2 max-w-2xl text-ink-600">{sub}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

function CrisisLink({ children = "crisis lines" }: { children?: ReactNode }) {
  return (
    <Link to="/crisis" className="font-semibold text-rose-700 underline underline-offset-2 hover:text-rose-800">
      {children}
    </Link>
  );
}

function SupportStrip({ title, text }: { title: string; text: string }) {
  const links = useSupportLinks();
  return (
    <aside aria-label="Ways to get support" className="mx-auto my-2 max-w-6xl px-4 sm:px-6">
      <div className="flex flex-col gap-4 rounded-2xl bg-plum-700 p-5 text-plum-50 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="font-display text-lg font-semibold text-plum-50">{title}</h3>
          <p className="text-sm text-plum-100">{text}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {links.map((l) => (
            <Link
              key={l.key}
              to={l.href}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold text-plum-800 hover:bg-plum-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-50"
            >
              <l.Icon className="h-4 w-4" aria-hidden="true" />
              {l.cta}
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}

function DoDont({ helps, avoid, helpTitle = "What helps", avoidTitle = "Better to avoid", headingLevel: H = "h4" }: { helps: string[]; avoid: string[]; helpTitle?: string; avoidTitle?: string; headingLevel?: "h3" | "h4" }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl bg-teal-50 p-4">
        <H className="font-display text-sm font-semibold text-teal-800">{helpTitle}</H>
        <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
          {helps.map((h) => (
            <li key={h} className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
              {h}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-xl bg-rose-50 p-4">
        <H className="font-display text-sm font-semibold text-rose-800">{avoidTitle}</H>
        <ul className="mt-2 space-y-1.5 text-sm text-ink-700">
          {avoid.map((a) => (
            <li key={a} className="flex gap-2">
              <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
              {a}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ResourcesPage() {
  usePageMeta(PAGE_META.resources);
  const navigate = useNavigate();
  const support = useSupportLinks();
  const barRef = useRef<HTMLDivElement>(null);
  const { top: stickyTop, bar: barH } = useStickyOffsets(barRef);
  // A link like /resources#res-help (from a result) should land on that section.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const t = window.setTimeout(() => scrollToElement(document.getElementById(hash.slice(1))), 150);
    return () => window.clearTimeout(t);
  }, [hash]);

  return (
    <div
      className="min-h-screen bg-paper font-sans text-ink"
      style={{ "--res-offset": `${stickyTop + barH + 16}px` } as React.CSSProperties}
    >
      <LandingHeader onCrisisClick={() => navigate("/crisis")} />

      <main id="main-content" tabIndex={-1}>
        {/* Intro */}
        <header className="bg-gradient-to-b from-teal-50 to-paper pt-12 pb-8 sm:pt-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Resources</p>
            <h1 className="mt-2 max-w-3xl font-display text-3xl font-bold leading-tight text-ink-900 sm:text-5xl text-balance">
              Student resource hub
            </h1>
            <p className="mt-4 max-w-2xl text-lg text-ink-600">
              A plain guide for the weeks that feel heavy. Work out what is going on, find the words for a friend, build
              a plan for bad nights, and know where to turn.
            </p>
          </div>
        </header>

        {/* Jump links stay on screen under the site header while the page scrolls
            (it is a long page: about 3,900 words). One row that scrolls sideways
            on phones so it costs a single line of height. */}
        <div
          ref={barRef}
          className="sticky z-[var(--z-sticky)] border-b border-ink-200/60 bg-paper/95 backdrop-blur-md"
          style={{ top: stickyTop }}
        >
          <div className="mx-auto max-w-6xl px-4 py-2 sm:px-6">
            <nav aria-label="On this page" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 sm:flex-wrap sm:overflow-visible">
              {JUMP_LINKS.map((j) => (
                <a
                  key={j.id}
                  href={`#${j.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    const el = document.getElementById(j.id);
                    scrollToElement(el);
                  }}
                  className="inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-ink-200 bg-card px-3 text-sm font-medium text-ink-700 hover:border-teal-300 hover:text-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
                >
                  {j.label}
                </a>
              ))}
            </nav>
          </div>
        </div>

        {/* Urgent */}
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div role="note" className="flex gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-5">
            <AlertTriangle className="h-6 w-6 shrink-0 text-rose-700" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-semibold text-rose-900">If you or someone else is in danger right now</h2>
              <p className="mt-1 text-sm text-ink-700">
                Call your local emergency number straight away and stay with the person until help arrives if you can.
                Confidential crisis numbers for your country are on our <CrisisLink>crisis page</CrisisLink>.
              </p>
            </div>
          </div>
        </div>

        {/* Quick facts */}
        <section aria-label="Quick facts" className="mx-auto mt-8 max-w-6xl px-4 sm:px-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STATS.map((s) => (
              <div key={s.value} className="rounded-2xl border border-ink-200/70 bg-card p-4 shadow-xs">
                <p className="font-display text-2xl font-bold text-plum-700">{s.value}</p>
                <p className="mt-1 text-sm text-ink-600">{s.text}</p>
              </div>
            ))}
          </div>
        </section>

        <Section
          id="res-spot"
          kicker="Gut check"
          title="Stressed, or something more?"
          sub="Worry, sadness and nerves come with being human. What matters is how much, how long, and what it is doing to your days."
          alt
        >
          <div className="space-y-3">
            {COMPARISONS.map((c) => (
              <div key={c.key} className="grid gap-2 rounded-2xl border border-ink-200/70 bg-card p-4 sm:grid-cols-[9rem_1fr_1fr] sm:gap-4">
                <h3 className="font-display font-semibold text-ink-900">{c.key}</h3>
                <p className="text-sm text-ink-700">
                  <span className="mb-0.5 block text-2xs font-bold uppercase tracking-wider text-teal-700">Usually normal</span>
                  {c.normal}
                </p>
                <p className="text-sm text-ink-700">
                  <span className="mb-0.5 block text-2xs font-bold uppercase tracking-wider text-rose-700">Worth acting on</span>
                  {c.act}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm italic text-ink-600">
            Not sure which column you are in? Not being sure is a good enough reason to ask someone.
          </p>
        </Section>

        <Section
          id="res-stories"
          kicker="Real situations"
          title="Four situations. One might sound familiar."
          sub="These stories are made up from the kinds of things students tell us. Names and details are invented."
        >
          <div className="grid gap-6 lg:grid-cols-2">
            {STORIES.map((s) => (
              <article key={s.id} className={cn("overflow-hidden rounded-2xl border bg-card shadow-xs", STORY_TONES[s.tone].ring)}>
                <div className="relative">
                  <img src={s.art} alt={s.artAlt} width={400} height={260} loading="lazy" className="block h-auto w-full" />
                  <span className={cn("absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-bold", STORY_TONES[s.tone].tag)}>
                    {s.tag}
                  </span>
                </div>
                <div className="space-y-3 p-5">
                  <h3 className="font-display text-xl font-semibold text-ink-900">{s.title}</h3>
                  <p className="text-sm text-ink-700">
                    <b className="text-ink-900">What you might notice.</b> {s.notice}
                  </p>
                  <p className="text-sm text-ink-700">
                    <b className="text-ink-900">Why it matters.</b> {s.matters}
                  </p>
                  <DoDont helps={s.helps} avoid={s.avoid} />
                </div>
              </article>
            ))}
          </div>
        </Section>

        <SupportStrip
          title="Saw yourself in one of these?"
          text="You do not have to work it out alone. Pick the way in that feels easiest today."
        />

        <Section
          id="res-small"
          kicker="Small things"
          title="Small things count"
          sub="None of this replaces real support. These habits make hard weeks a bit easier to get through. Pick one, not all of them."
          alt
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {HABITS.map((h) => {
              const Icon = HABIT_ICONS[h.icon];
              return (
                <div key={h.title} className="rounded-2xl border border-ink-200/70 bg-card p-4">
                  <Icon className="h-6 w-6 text-teal-700" aria-hidden="true" />
                  <h3 className="mt-2 font-display font-semibold text-ink-900">{h.title}</h3>
                  <p className="mt-1 text-sm text-ink-600">{h.text}</p>
                </div>
              );
            })}
          </div>
          <div className="mt-6">
            <MiniQuests />
          </div>
        </Section>

        <Section id="res-talk" kicker="For your friends" title="How to talk to a friend who is struggling">
          <div className="grid items-start gap-8 lg:grid-cols-[2fr_3fr]">
            <img
              src={friendsArt}
              alt="Two friends on a bench, one listening while the other opens up"
              width={520}
              height={300}
              loading="lazy"
              className="h-auto w-full rounded-2xl"
            />
            <div>
              <DoDont helps={TALK_HELPFUL} avoid={TALK_LESS_HELPFUL} helpTitle="Helpful" avoidTitle="Less helpful" headingLevel="h3" />
              <p className="mt-4 rounded-xl border-l-4 border-gold-400 bg-gold-50 p-4 text-sm text-ink-700">
                Looking after a friend can be tiring. Keep your own sleep, food and support in place, and talk to someone
                yourself if it starts to weigh on you.
              </p>
            </div>
          </div>
          <h3 className="mt-10 font-display text-xl font-semibold text-ink-900">Lines you can steal</h3>
          <p className="mt-1 text-sm text-ink-600">You do not need the perfect words. Say it plainly and mean it.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LINES.map((l) => (
              <blockquote key={l} className="rounded-2xl bg-plum-50 p-4 font-display text-base text-plum-900">
                &ldquo;{l}&rdquo;
              </blockquote>
            ))}
          </div>
          <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-5">
            <h4 className="font-display font-semibold text-rose-900">If you are worried about someone's safety, ask directly</h4>
            <p className="mt-1 text-sm text-ink-700">
              Try: &ldquo;Are you thinking about hurting yourself?&rdquo; Asking does not put the idea in someone's head. It
              usually brings relief, because they get to stop carrying it alone. If the answer is yes, stay with them, keep
              listening, and open the <CrisisLink /> together or call emergency services. You do not have to fix it. You
              only have to stay and bring in help.
            </p>
          </div>
        </Section>

        <SupportStrip
          title="Easier said out loud, or written down first?"
          text="Write it to a companion that will not judge, talk with other students, or book a real person."
        />

        <Section
          id="res-signs"
          kicker="Signs"
          title="Signs to watch for"
          sub="A sign is a nudge to check in. You do not need a label to ask for support, and you do not need to be sure."
          alt
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SIGNS.map((s) => (
              <div
                key={s.title}
                className={cn(
                  "rounded-2xl border p-4",
                  s.critical ? "border-rose-300 bg-rose-50" : "border-ink-200/70 bg-card",
                )}
              >
                <h3 className={cn("font-display font-semibold", s.critical ? "text-rose-900" : "text-ink-900")}>{s.title}</h3>
                <p className="mt-1 text-sm text-ink-600">{s.text}</p>
                <p className="mt-3 text-sm text-ink-700">
                  <b>Next step.</b>{" "}
                  {s.crisis ? (
                    <>
                      {s.next.replace(/crisis lines.*$/, "")}
                      <CrisisLink />
                      {s.next.match(/crisis lines(.*)$/)?.[1]}
                    </>
                  ) : (
                    s.next
                  )}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-rose-700 p-5 text-rose-50 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold text-plum-50">
                In a critical situation, or thinking about any kind of self-harm?
              </h3>
              <p className="text-sm">Please open the crisis lines now. If someone is in immediate danger, call your local emergency number.</p>
            </div>
            <Link
              to="/crisis"
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-card px-5 text-sm font-bold text-rose-800 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-50"
            >
              Open the crisis lines
            </Link>
          </div>

          <h3 className="mt-10 font-display text-xl font-semibold text-ink-900">Not a critical moment, but want some support?</h3>
          <p className="mt-1 text-sm text-ink-600">Pick whichever feels easiest right now.</p>
          <div className={cn("mt-4 grid gap-3", support.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2")}>
            {support.map((w) => (
              <Link
                key={w.key}
                to={w.href}
                className={cn(
                  "group flex flex-col rounded-2xl border p-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
                  w.tone,
                )}
              >
                <w.Icon className="h-7 w-7 text-plum-700" aria-hidden="true" />
                <h4 className="mt-2 font-display text-lg font-semibold text-ink-900">{w.title}</h4>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-600">{w.product}</p>
                <p className="mt-2 text-sm text-ink-700">{w.text}</p>
                <span className="mt-auto pt-4 text-sm font-semibold text-plum-700 group-hover:underline">{w.cta} →</span>
              </Link>
            ))}
          </div>
        </Section>

        <Section
          id="res-reset"
          kicker="Reset"
          title="Two minutes to get your head back"
          sub="For the moment your thoughts are racing or your chest feels tight. These will not fix everything. They give you a bit of room to think."
        >
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-teal-200/70 bg-teal-50/60 p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700">2 min</p>
              <h3 className="font-display text-lg font-semibold text-ink-900">Box breathing</h3>
              <p className="mb-4 text-sm text-ink-600">In for four, hold for four, out for four, hold for four. Follow the circle.</p>
              <BoxBreathing />
            </div>
            <div className="rounded-2xl border border-gold-200/70 bg-gold-50/60 p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-gold-800">1 min</p>
              <h3 className="font-display text-lg font-semibold text-ink-900">5, 4, 3, 2, 1</h3>
              <p className="mb-4 text-sm text-ink-600">Pull your attention out of your head and into the room. Go slowly.</p>
              <Grounding />
            </div>
            <div className="rounded-2xl border border-plum-200/70 bg-plum-50/60 p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-plum-700">5 min</p>
              <h3 className="font-display text-lg font-semibold text-ink-900">Thought check</h3>
              <p className="mb-4 text-sm text-ink-600">
                A spiral usually has three parts: what happened, what you told yourself, and what you felt or did next.
              </p>
              <ThoughtCheck />
            </div>
          </div>
          <p className="mt-4 flex items-center gap-2 text-sm text-ink-600">
            <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Nothing typed on this page is saved or sent anywhere. Close the page and it is gone.
          </p>
        </Section>

        <Section
          id="res-myths"
          kicker="Myths"
          title="Things people get wrong"
          sub="Tap a card to flip it. Most of these myths stop students from asking for help."
          alt
        >
          <MythCards />
        </Section>

        <Section
          id="res-plan"
          kicker="Safety plan"
          title="Write your plan while you feel okay"
          sub="A safety plan is a short list you write on a calmer day, for the days that are not. When things get loud, you will not have to think. You can just follow your own list. Fill in what you can. Skipping steps is fine."
        >
          <div className="max-w-3xl">
            <SafetyPlan />
            <p className="mt-4 text-sm text-ink-600">
              This stays on your screen and is never sent to us. Nothing is saved, so print it, copy it or screenshot it
              before you close the page, then keep it where you can find it fast, such as your phone's notes.
            </p>
          </div>
        </Section>

        <Section id="res-help" kicker="Where to go" title="Where to get help, from nearest to furthest" alt>
          <ol className="grid gap-3 md:grid-cols-2">
            {HELP_LADDER.map((h, i) => {
              const Icon = LADDER_ICONS[i];
              return (
                <li key={h.title} className="flex gap-4 rounded-2xl border border-ink-200/70 bg-card p-5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-100 text-teal-800">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-display font-semibold text-ink-900">
                      {i + 1}. {h.title}
                    </h3>
                    <p className="mt-1 text-sm text-ink-600">
                      {h.text}
                      {h.crisisLink && (
                        <>
                          {" "}
                          <CrisisLink>Open the crisis page</CrisisLink>.
                        </>
                      )}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {[
              { t: "Private by default", d: "We do not share your individual details, journals or chats with your university or with other students." },
              { t: "Works with your campus", d: "Partner campuses see overall trends for large groups only. Never individual check-ins, messages or identities." },
              { t: "Help when it is urgent", d: "Crisis lines and grounding tools are listed by country on our crisis page." },
            ].map((x) => (
              <div key={x.t} className="rounded-2xl bg-teal-50 p-4">
                <h3 className="font-display font-semibold text-teal-900">{x.t}</h3>
                <p className="mt-1 text-sm text-ink-700">{x.d}</p>
              </div>
            ))}
          </div>

          <h3 className="mt-10 font-display text-xl font-semibold text-ink-900">When some students find it harder to ask</h3>
          <p className="mt-1 text-sm text-ink-600">Some students face extra barriers. Naming them can make it easier to get past them.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {BARRIERS.map((b) => (
              <div key={b.title} className="rounded-2xl border border-ink-200/70 bg-card p-4">
                <h4 className="font-display font-semibold text-ink-900">{b.title}</h4>
                <p className="mt-2 text-sm text-ink-700">
                  <b>What gets in the way.</b> {b.gets}
                </p>
                <p className="mt-2 text-sm text-ink-700">
                  <b>What can help.</b> {b.helps}
                </p>
              </div>
            ))}
          </div>
        </Section>

        <SupportStrip
          title="Pick the one that feels easiest today"
          text="Private by default, and your campus never sees your individual check-ins."
        />

        <Section
          id="res-learn"
          kicker="Keep going"
          title="Learn more, listen, explore"
          sub="Free places to go when you want to understand what is happening, or to help someone else. Several are based in the UK or Australia; for helplines in your own country, use our crisis page. Links open in a new tab."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LEARN_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col rounded-2xl border border-ink-200/70 bg-card p-4 hover:border-teal-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              >
                <span className="text-2xs font-bold uppercase tracking-wider text-teal-700">{l.kind}</span>
                <span className="mt-1 font-display font-semibold text-ink-900 group-hover:text-teal-800">
                  {l.title}
                  <ArrowUpRight className="ml-1 inline h-4 w-4" aria-hidden="true" />
                  <span className="sr-only"> (opens in a new tab)</span>
                </span>
                <span className="mt-1 text-sm text-ink-600">{l.text}</span>
                <span className="mt-auto pt-3 text-xs text-ink-600">{l.meta}</span>
              </a>
            ))}
          </div>
        </Section>

        <Section id="res-faq" kicker="FAQ" title="Quick answers" alt>
          <div className="max-w-3xl space-y-2">
            {FAQS.map((f) => (
              <details key={f.q} className="group rounded-2xl border border-ink-200/70 bg-card p-4 open:border-plum-200">
                <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-3 font-display font-semibold text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 rounded-md">
                  {f.q}
                  <span className="text-plum-600 transition-transform group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true">+</span>
                </summary>
                <p className="mt-2 text-sm text-ink-700">{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* Close */}
        <section className="mx-auto max-w-6xl px-4 py-14 text-center sm:px-6">
          <PenLine className="mx-auto h-8 w-8 text-plum-500" aria-hidden="true" />
          <h2 className="mt-3 font-display text-2xl font-bold text-ink-900 sm:text-3xl">It is okay not to be okay.</h2>
          <p className="mx-auto mt-2 max-w-xl text-ink-600">
            The sooner you ask for support, the easier it is to feel better. You do not have to wait until things are bad
            enough. Talk to someone this week.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to={support[0].href} className={buttonClasses("primary", "md")}>
              {support[0].cta}
            </Link>
            <Link to="/crisis" className={buttonClasses("secondary", "md")}>
              See crisis numbers
            </Link>
          </div>
          <p className="mx-auto mt-10 max-w-3xl text-xs text-ink-600">
            <b>About this resource.</b> WellMindly is a non-clinical platform. This page shares general information to
            support students. It does not diagnose or treat anything and it is not a crisis service. If you or someone else
            is in a critical situation, open the <CrisisLink /> or call your local emergency number. The situations
            described are made up.
          </p>
        </section>
      </main>

      <LandingFooter onCrisisClick={() => navigate("/crisis")} />
    </div>
  );
}
