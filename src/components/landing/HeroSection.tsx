import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Shield, Check, MessageCircleQuestion, MessagesSquare, Sparkles, Video, Star } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { MOODS, moodByRating } from "../../lib/mood";
import type { MoodRating } from "../../lib/mood";
import { MoodFace } from "../ui/MoodFace";
import { buttonClasses, Badge } from "../ui";
import { cn } from "../../lib/cn";
import { scrollToElement } from "../../lib/a11y";
import { trackEvent } from "../../lib/analytics";
import api from "../../services/api";
import { checkinBody, checkinTimezoneParams } from "../../lib/timezone";

import studentPortraitClean from "../../assets/student_portrait_clean.webp";
import { skipEntranceAnimation } from "../../lib/prerender";


interface HeroSectionProps {
  onCheckInClick?: () => void;
  onBookCoachClick?: () => void;
  onBubbleClick?: (bubbleId: "writemindly" | "talkmindly" | "blueprints") => void;
}

export function HeroSection({
  onCheckInClick,
  onBookCoachClick,
  onBubbleClick,
}: HeroSectionProps) {
  const { isAuthenticated } = useAuth();
  const [selectedMood, setSelectedMood] = useState<MoodRating | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  /** Taps are cheap and students change their mind mid-scale, so only the most
   *  recent request is allowed to decide what the footer says. */
  const tapSeq = useRef(0);

  // A student who is signed in and already checked in today should not be asked
  // as though they hadn't. Read the same endpoint the dashboard reads.
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    api
      .get("/students/me/daily-checkin", { params: checkinTimezoneParams() })
      .then((res) => {
        const existing = res.data?.checkin;
        // A tap that landed first wins - don't overwrite it with server state.
        if (cancelled || tapSeq.current !== 0 || typeof existing !== "number") return;
        setSelectedMood(existing as MoodRating);
        setSaveState("saved");
      })
      .catch(() => {
        // The widget still works without it; nothing worth alarming anyone over.
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const handleMoodTap = (rating: MoodRating) => {
    const next = selectedMood === rating ? null : rating;
    setSelectedMood(next);

    if (next !== null) {
      // A bare count: the consent banner promises analytics never include
      // moods, so the rating stays out (and the sanitiser drops it anyway).
      trackEvent("hero_mood_selected");
    }

    const seq = ++tapSeq.current;

    if (!isAuthenticated || next === null) {
      setSaveState("idle");
      return;
    }

    setSaveState("saving");
    // Same route as the dashboard check-in. It updates today's row instead of
    // inserting another, so re-tapping corrects the mood rather than stacking.
    api
      .post("/students/me/daily-checkin", checkinBody(next))
      .then(() => {
        if (seq === tapSeq.current) setSaveState("saved");
      })
      .catch((err) => {
        console.error("Failed to save mood from the landing hero:", err);
        if (seq === tapSeq.current) setSaveState("error");
      });
  };

  const handleBubble = (bubbleId: "writemindly" | "talkmindly" | "blueprints") => {
    if (onBubbleClick) {
      onBubbleClick(bubbleId);
    } else {
      scrollToElement(document.getElementById("explore-tools"));
    }
  };

  const handleBook = () => {
    if (onBookCoachClick) {
      onBookCoachClick();
    } else {
      scrollToElement(document.getElementById("coaching-section"));
    }
  };

  return (
    <section className="pt-6 pb-12 sm:pt-16 sm:pb-24">
      <div className="grid grid-cols-1 lg:grid-cols-2 lg:items-center lg:gap-16 gap-8 sm:gap-12">
        {/* Left Column: Typography, CTAs, Live Mood Tap */}
        <motion.div
          initial={skipEntranceAnimation ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="flex flex-col items-start order-2 lg:order-1"
        >
          {/* Eyebrow */}
          <span className="text-2xs font-bold uppercase tracking-wide text-plum-600 mb-4">
            Peer Support and Self-Reflection
          </span>

          {/* Headline - max 3 lines at 375px */}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink-900 text-balance leading-[1.15]">
            Clearer minds.<br />
            <span className="text-plum-600 inline-block">Lighter days.</span>
          </h1>

          {/* Subhead */}
          <p className="mt-5 text-base sm:text-lg text-ink-600 max-w-xl text-pretty leading-relaxed">
            A warm, anonymous space to pause, check in, and unpack what you're carrying. No pressure, no diagnostic labels. Just a space to understand yourself.
          </p>

          {/* Exactly two CTAs */}
          <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className={buttonClasses("primary", "lg", "w-full sm:w-auto justify-center min-h-12 text-center")}
              >
                Go to dashboard
              </Link>
            ) : (
              <button
                type="button"
                onClick={onCheckInClick}
                className={buttonClasses("primary", "lg", "w-full sm:w-auto justify-center min-h-12 text-center inline-flex items-center gap-2 shadow-sm")}
              >
                <Sparkles className="w-4 h-4 text-gold-300" aria-hidden="true" />
                Take 2-min Emotional Check-in
              </button>
            )}

            <a
              href="#explore-tools"
              onClick={(e) => {
                e.preventDefault();
                scrollToElement(document.getElementById("explore-tools"));
              }}
              className={buttonClasses("ghost", "lg", "w-full sm:w-auto justify-center min-h-12 text-center")}
            >
              Explore how it works
            </a>
          </div>

          {/* Interactive Live Mood Tap */}
          <div className="mt-8 w-full rounded-2xl border border-ink-200/80 bg-card/70 backdrop-blur-sm p-4 sm:p-5 shadow-sm">
            <p className="text-sm font-semibold text-ink-700 mb-3">
              How are you right now?
            </p>

            <div className="grid grid-cols-5 gap-1.5">
              {MOODS.map((m) => {
                const isSelected = selectedMood === m.rating;
                return (
                  <button
                    type="button"
                    key={m.rating}
                    onClick={() => handleMoodTap(m.rating)}
                    aria-label={m.label}
                    className={cn(
                      "flex flex-col items-center justify-center p-2 rounded-xl transition-all cursor-pointer min-h-11",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
                      isSelected
                        ? cn(m.soft, m.text, "ring-2 ring-current")
                        : "bg-card/80 hover:bg-card text-ink-600 hover:text-ink-900 border border-ink-100",
                    )}
                  >
                    <MoodFace rating={m.rating} className="h-6 w-6" />
                    <span className="text-2xs font-semibold mt-1 select-none">{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Revealed Affirmation */}
            {selectedMood && (
              <div className="mt-4 p-3.5 rounded-xl bg-ink-50/80 border border-ink-200/60 transition-opacity duration-200">
                <div className="flex items-start gap-2.5">
                  <span className="text-base shrink-0 select-none" aria-hidden="true">
                    {moodByRating(selectedMood).affirmation.emoji}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-ink-900">
                      {moodByRating(selectedMood).affirmation.title}
                    </p>
                    <p className="text-xs text-ink-700 mt-0.5 leading-relaxed">
                      {moodByRating(selectedMood).affirmation.message}
                    </p>
                  </div>
                </div>
                {isAuthenticated ? (
                  <p
                    className="text-2xs text-ink-500 mt-3 pt-2.5 border-t border-ink-200/50"
                    aria-live="polite"
                  >
                    {saveState === "error" ? (
                      "We couldn't save that just now. You can check in again from your dashboard."
                    ) : saveState === "saved" ? (
                      <>
                        Saved to today's check-in.{" "}
                        <Link
                          to="/dashboard"
                          className="font-semibold text-plum-700 underline hover:text-plum-900"
                        >
                          See it on your dashboard
                        </Link>
                        .
                      </>
                    ) : (
                      "Saving this to today's check-in…"
                    )}
                  </p>
                ) : (
                  <p className="text-2xs text-ink-500 mt-3 pt-2.5 border-t border-ink-200/50">
                    Nothing saved yet.{" "}
                    <Link to="/login" className="font-semibold text-plum-700 underline hover:text-plum-900">
                      Sign in
                    </Link>{" "}
                    to save your mood and watch it over time.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Trust Strip */}
          <div className="mt-8 pt-5 border-t border-ink-200/60 w-full flex flex-wrap items-center gap-x-6 gap-y-2 text-2xs text-ink-600">
            <span className="flex items-center gap-1.5 font-medium">
              <Shield className="w-4 h-4 text-teal-600" aria-hidden="true" />
              No identifying data shared with your school
            </span>
            <span className="flex items-center gap-1.5 font-medium">
              <Check className="w-4 h-4 text-teal-600" aria-hidden="true" />
              Private by default
            </span>
          </div>
        </motion.div>

        {/* Right Column: Hero Art with Clearly Labelled Previews & Mobile Feature Chips */}
        <div className="relative flex w-full flex-col items-center gap-4 sm:min-h-[440px] sm:flex-row sm:justify-center sm:gap-0 order-1 lg:order-2">
          {/* Background Aura Glow */}
          <div className="absolute -inset-4 bg-gradient-to-tr from-sage-50/50 to-coral-50/50 rounded-[2.5rem] blur-2xl opacity-60 pointer-events-none" />

          {/* Student Portrait & Mobile Pop-up Chips Container */}
          <div className="relative w-full max-w-[325px] sm:max-w-sm flex items-center justify-center">
            {/* Main image container */}
            <div className="relative overflow-hidden rounded-[2rem] sm:rounded-[2.5rem] border border-ink-200 bg-ink-50/40 shadow-xl w-full aspect-[4/5] flex items-center justify-center">
              {/* The page's Largest Contentful Paint: fetch it ahead of other images. */}
              <img
                src={studentPortraitClean}
                alt="University student smiling in a calm campus setting"
                className="w-full h-full object-cover"
                fetchPriority="high"
              />
            </div>

            {/* Mobile-only Gen-Z Floating Feature Popups Over Image */}
            {/* 1. 5-min Check-in - Top Left */}
            <button
              type="button"
              onClick={onCheckInClick}
              className="sm:hidden absolute -top-3 -left-2 z-20 bg-card/95 backdrop-blur-md border border-ink-200/90 hover:border-gold-400 rounded-2xl px-2.5 py-1.5 shadow-md flex items-center gap-1.5 active:scale-95 transition-all text-left cursor-pointer"
              aria-label="Take 5-min emotional check-in"
            >
              <span className="w-6 h-6 rounded-xl bg-gold-50 text-gold-700 flex items-center justify-center shrink-0 border border-gold-200/60">
                <Sparkles className="w-3.5 h-3.5 text-gold-600" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-2xs font-extrabold text-ink-900 leading-tight">
                  5-min check-in ✨
                </span>
                <span className="text-2xs text-gold-800 font-semibold leading-tight">
                  how am I rn?
                </span>
              </span>
            </button>

            {/* 2. Book a session - Top Right */}
            <button
              type="button"
              onClick={handleBook}
              className="sm:hidden absolute top-8 -right-2 z-20 bg-card/95 backdrop-blur-md border border-ink-200/90 hover:border-coral-400 rounded-2xl px-2.5 py-1.5 shadow-md flex items-center gap-1.5 active:scale-95 transition-all text-left cursor-pointer"
              aria-label="Book a session: 1-on-1 counselor"
            >
              <span className="w-6 h-6 rounded-xl bg-coral-50 text-coral-700 flex items-center justify-center shrink-0 border border-coral-200/60">
                <Video className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-2xs font-extrabold text-ink-900 leading-tight">
                  Book a counselor 💬
                </span>
                <span className="text-2xs text-coral-700 font-semibold leading-tight">
                  1-on-1 session
                </span>
              </span>
            </button>

            {/* 3. TalkMindly - Mid/Bottom Right */}
            <button
              type="button"
              onClick={() => handleBubble("talkmindly")}
              className="sm:hidden absolute bottom-12 -right-2 z-20 bg-card/95 backdrop-blur-md border border-ink-200/90 hover:border-plum-400 rounded-2xl px-2.5 py-1.5 shadow-md flex items-center gap-1.5 active:scale-95 transition-all text-left cursor-pointer"
              aria-label="Open TalkMindly: is it just me or..."
            >
              <span className="w-6 h-6 rounded-xl bg-plum-50 text-plum-700 flex items-center justify-center shrink-0 border border-plum-200/60">
                <MessagesSquare className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-2xs font-extrabold text-ink-900 leading-tight">
                  TalkMindly 🫂
                </span>
                <span className="text-2xs text-plum-700 font-semibold leading-tight">
                  is it just me or...
                </span>
              </span>
            </button>

            {/* 4. WriteMindly - Bottom Left */}
            <button
              type="button"
              onClick={() => handleBubble("writemindly")}
              className="sm:hidden absolute -bottom-3 -left-2 z-20 bg-card/95 backdrop-blur-md border border-ink-200/90 hover:border-teal-400 rounded-2xl px-2.5 py-1.5 shadow-md flex items-center gap-1.5 active:scale-95 transition-all text-left cursor-pointer"
              aria-label="Open WriteMindly: who even am I rn"
            >
              <span className="w-6 h-6 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 border border-teal-200/60">
                <MessageCircleQuestion className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-2xs font-extrabold text-ink-900 leading-tight">
                  WriteMindly AI 💭
                </span>
                <span className="text-2xs text-teal-700 font-semibold leading-tight">
                  reflection bot
                </span>
              </span>
            </button>
          </div>

          {/* Desktop Preview Cards (Hidden on Mobile) */}
          <div className="hidden sm:contents">
            {/* Preview Card 1: Today's Tone */}
            <button
              type="button"
              onClick={onCheckInClick}
              className="sm:absolute sm:bottom-6 sm:left-0 lg:-left-6 bg-card/95 backdrop-blur-md border border-ink-200 hover:border-plum-400 rounded-2xl p-3.5 sm:p-4 shadow-xl flex flex-col gap-1 max-w-[220px] z-20 text-left cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              aria-label="Preview: Today's tone check-in card"
            >
              <div className="flex flex-col items-start gap-1 w-full sm:flex-row sm:items-center sm:justify-between sm:gap-0">
                <span className="text-2xs text-ink-500 font-bold uppercase tracking-wider">Today's tone</span>
                <Badge tone="primary" size="sm">Preview</Badge>
              </div>
              <div className="text-xs sm:text-sm font-semibold text-ink-900">Finding your footing &rarr;</div>
              <div className="flex gap-1.5 mt-1">
                <span className="w-2 h-2 rounded-full bg-teal-500" />
                <span className="w-2 h-2 rounded-full bg-gold-400" />
                <span className="w-2 h-2 rounded-full bg-rose-400 opacity-60" />
                <span className="w-2 h-2 rounded-full bg-plum-400 opacity-60" />
              </div>
            </button>

            {/* Preview Card 2: 1-on-1 Support / Book a Coach Online */}
            <button
              type="button"
              onClick={handleBook}
              className="sm:absolute sm:top-8 sm:right-0 lg:-right-4 bg-card/95 backdrop-blur-md border border-ink-200 hover:border-coral-400 rounded-2xl p-3.5 sm:p-4 shadow-xl flex items-center gap-3 max-w-[240px] z-20 text-left cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              aria-label="Preview: Book a counselor online"
            >
              <div className="hidden sm:flex w-8 h-8 bg-coral-100 text-coral-700 rounded-xl items-center justify-center shrink-0 select-none">
                <Video className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-col items-start gap-1 w-full sm:flex-row sm:items-center sm:justify-between sm:gap-0 mb-0.5">
                  <span className="text-2xs text-ink-500 font-bold uppercase tracking-wider sm:truncate">1-on-1 Support</span>
                  <Badge tone="coral" size="sm">Preview</Badge>
                </div>
                <div className="text-xs font-bold text-ink-900 hover:text-coral-700 transition-colors sm:truncate">
                  Book a counselor online &rarr;
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="inline-flex items-center gap-0.5 text-2xs font-bold text-gold-800 bg-gold-50 px-1.5 py-0.5 rounded-md border border-gold-200/60">
                    <Star className="w-3 h-3 fill-gold-400 text-gold-500" aria-hidden="true" />
                    4.9
                  </span>
                  <span className="text-2xs text-coral-700 font-semibold truncate">
                    Uni students only
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* Floating Bubble 1: who even am I rn */}
          <button
            type="button"
            onClick={() => handleBubble("writemindly")}
            className="hidden sm:flex absolute top-4 sm:left-0 lg:-left-8 bg-card/90 backdrop-blur-md border border-ink-200 hover:border-teal-400 rounded-2xl px-4 py-2.5 min-h-11 shadow-md text-xs font-semibold text-ink-600 hover:text-ink-900 max-w-[170px] z-10 select-none cursor-pointer transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 items-center gap-1.5"
          >
            <MessageCircleQuestion className="h-3.5 w-3.5" aria-hidden="true" /> who even am I rn
          </button>

          {/* Floating Bubble 2: is it just me or... */}
          <button
            type="button"
            onClick={() => handleBubble("talkmindly")}
            className="hidden sm:flex absolute bottom-32 sm:right-0 lg:-right-6 bg-card/90 backdrop-blur-md border border-ink-200 hover:border-plum-400 rounded-2xl px-4 py-2.5 min-h-11 shadow-md text-xs font-semibold text-ink-600 hover:text-ink-900 max-w-[160px] z-10 select-none cursor-pointer transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 items-center gap-1.5"
          >
            <MessagesSquare className="h-3.5 w-3.5" aria-hidden="true" /> is it just me or...
          </button>

          {/* Floating Bubble 3: what am I actually good at? */}
          <button
            type="button"
            onClick={() => handleBubble("blueprints")}
            className="hidden sm:flex absolute -bottom-2 sm:right-12 bg-card/90 backdrop-blur-md border border-ink-200 hover:border-gold-400 rounded-2xl px-4 py-2.5 min-h-11 shadow-md text-xs font-semibold text-ink-600 hover:text-ink-900 max-w-[200px] z-10 select-none cursor-pointer transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 items-center gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> what am I actually good at?
          </button>
        </div>
      </div>
    </section>
  );
}
