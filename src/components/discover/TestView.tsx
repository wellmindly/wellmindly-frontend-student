import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, X } from "lucide-react";
import { Button, Card, ConfirmSheet, HelpPill, IconButton, PresenceSwap, ProgressBar } from "../ui";
import { cn } from "../../lib/cn";
import { displayQuizTitle } from "../../lib/wellbeing";
import type { TestDef, PictureOption } from "./types";
import { PictureMode } from "./PictureMode";
import { PairMode } from "./PairMode";
import { LikertMode } from "./LikertMode";
import { useInnerBack } from "../../lib/innerBack";

/** Pause after choosing an answer, long enough to see it register. */
export const ANSWER_ADVANCE_MS = 250;
/**
 * Pause after the last answer before the result opens. Longer than the
 * per-question pause so the choice visibly lands and Back can still undo it.
 */
export const FINISH_ADVANCE_MS = 700;

/** Every question has an answer. A result is never scored from a gap. */
export function isComplete(total: number, resp: (number | string)[]): boolean {
  for (let i = 0; i < total; i++) if (resp[i] === undefined || resp[i] === null) return false;
  return true;
}

interface TestViewProps {
  cur: TestDef;
  qi: number;
  resp: (number | string)[];
  total: number;
  progress: number;
  /**
   * Dashboard only. On phones the page chrome is hidden around the test, so the
   * view draws its own slim top bar (close, "3 of 10", Help) and a bottom action
   * bar. Off, it renders as a card like the public /discover page.
   */
  focusChrome?: boolean;
  onBackClick: () => void;
  /** Browser or Android back with no answers yet leaves the tab (the check-in)
   *  instead of calling onBackClick. With answers it always asks first. */
  backLeavesTab?: boolean;
  onPrevQuestion: () => void;
  onNextQuestion: () => void;
  onPickPicture: (opt: PictureOption) => void;
  onPickPair: (val: string) => void;
  onPickLikert: (val: number) => void;
}

export function TestView({
  cur,
  qi,
  resp,
  total,
  progress,
  focusChrome = false,
  onBackClick,
  backLeavesTab = false,
  onPrevQuestion,
  onNextQuestion,
  onPickPicture,
  onPickPair,
  onPickLikert,
}: TestViewProps) {
  const reduceMotion = useReducedMotion();
  const questionRef = useRef<HTMLDivElement>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    questionRef.current?.focus({ preventScroll: true });
  }, [qi]);

  // Single-choice answers move on by themselves. The timer is cleared if the
  // student goes Back, changes question or leaves, and calls the latest
  // onNextQuestion so it sees the answer that was just recorded.
  const nextRef = useRef(onNextQuestion);
  useEffect(() => {
    nextRef.current = onNextQuestion;
  });
  // The question that is on screen now. The one fading out is still mounted for
  // a moment with the handlers of its own render, so a tap on it is ignored.
  const currentQi = useRef(qi);
  useEffect(() => {
    currentQi.current = qi;
  });
  const timer = useRef<number | undefined>(undefined);
  // An answer was just picked and the move on is scheduled: Next is not shown,
  // so it cannot flash up for a quarter of a second.
  const [pending, setPending] = useState(false);
  const clearTimer = () => {
    window.clearTimeout(timer.current);
    setPending(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // One finish per visit to the last question, whether it comes from the timer
  // or from "See results" (useDashboard also refuses a second submission).
  const finished = useRef(false);
  useEffect(() => {
    clearTimer();
    finished.current = false;
  }, [qi]);

  const isPicture = cur.kind === "picture";
  const isPairs = cur.kind === "pairs";
  const isLast = qi >= total - 1;
  const answered = resp[qi] !== undefined;
  const canFinish = isComplete(total, resp);
  // Read when the timer fires, after the parent has stored the last answer.
  const canFinishRef = useRef(canFinish);
  useEffect(() => {
    canFinishRef.current = canFinish;
  });

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    nextRef.current();
  };
  const advanceSoon = () => {
    clearTimer();
    const from = qi;
    setPending(true);
    timer.current = window.setTimeout(
      () => {
        setPending(false);
        if (currentQi.current !== from) return;
        // The last answer opens the result by itself, but only once every
        // question has an answer: a result is never scored from a gap.
        if (isLast) {
          if (canFinishRef.current) finish();
        } else nextRef.current();
      },
      isLast ? FINISH_ADVANCE_MS : ANSWER_ADVANCE_MS,
    );
  };
  const pickLikert = (v: number) => {
    if (qi !== currentQi.current) return;
    onPickLikert(v);
    advanceSoon();
  };
  const pickPair = (v: string) => {
    if (qi !== currentQi.current) return;
    onPickPair(v);
    advanceSoon();
  };
  const goBack = () => {
    clearTimer();
    onPrevQuestion();
  };

  const hasAnswers = resp.some((v) => v !== undefined);
  const requestClose = () => {
    clearTimer();
    if (hasAnswers) setConfirmLeave(true);
    else onBackClick();
  };

  // Back (browser or Android) undoes the quiz step: with answers it asks first,
  // and back again on that sheet means "Keep going". The sheet itself closes on
  // Escape, which is what Android back sends to an open dialog.
  useInnerBack(() => {
    if (confirmLeave) {
      setConfirmLeave(false);
      return true;
    }
    if (hasAnswers) {
      clearTimer();
      setConfirmLeave(true);
      return true;
    }
    if (backLeavesTab) return false;
    clearTimer();
    onBackClick();
    return true;
  });

  const doneCount = Math.min(total, qi + (answered ? 1 : 0));
  // Next only where it helps: on a question answered earlier (after Back).
  // A fresh answer moves on by itself.
  const showNext = !isLast && answered && !pending;
  const showBar = qi > 0 || showNext || isLast;
  const pct = total > 0 ? (doneCount / total) * 100 : 0;

  return (
    <div
      className={cn(
        "mx-auto max-w-[640px] pt-7",
        focusChrome && "max-md:flex max-md:min-h-0 max-md:w-full max-md:flex-1 max-md:flex-col max-md:pt-0",
      )}
    >
      {focusChrome && (
        <div className="shrink-0 border-b border-ink-200/60 bg-card pt-safe md:hidden">
          <div className="flex h-12 items-center gap-1 px-2">
            <IconButton label="Close test" size="sm" variant="ghost" icon={<X />} onClick={requestClose} />
            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-2xs font-bold uppercase leading-tight tracking-[0.12em] text-ink-600">
                {displayQuizTitle(cur.title)}
              </p>
              {total > 1 && (
                <p className="text-sm font-semibold leading-tight text-ink-900">
                  {qi + 1} of {total}
                </p>
              )}
            </div>
            {/* A visible way to helplines stays on every screen, tests included. */}
            <HelpPill />
          </div>
          <div
            role="progressbar"
            aria-label="Quiz progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            aria-valuetext={`Question ${qi + 1} of ${total}`}
            className="h-1 bg-ink-100"
          >
            <div
              className={cn("h-full bg-plum-500", !reduceMotion && "transition-[width] duration-300")}
              // A sliver at 0% so the bar reads as a bar from the first question.
              style={{ width: `${Math.max(pct, 2)}%` }}
            />
          </div>
        </div>
      )}

      <Button
        variant="ghost"
        size="sm"
        // Same as the close button and back: asks first once there is an answer.
        onClick={requestClose}
        leadingIcon={<ArrowLeft />}
        className={cn("mb-5", focusChrome && "max-md:hidden")}
      >
        All tests
      </Button>

      <Card
        padding="lg"
        elevation="floating"
        className={cn(
          focusChrome &&
            "max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none",
        )}
      >
        <div
          className={cn(
            "flex min-h-0 flex-col",
            focusChrome && "max-md:flex-1 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4 max-md:pt-5",
            // The Back / Next bar below clears the home indicator when it shows;
            // without it (first question, picture quiz) the answers must.
            focusChrome && (!isPicture && showBar ? "max-md:pb-4" : "max-md:pb-[calc(1rem+var(--safe-area-bottom))]"),
          )}
        >
          <div className={cn(focusChrome && "max-md:hidden")}>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-600">{displayQuizTitle(cur.title)}</p>
            <ProgressBar
              className="mt-4"
              tone={cur.tone}
              value={progress}
              label="Quiz progress"
              valueText={`Question ${qi + 1} of ${total}`}
            />
          </div>

          {/* Question body */}
          <PresenceSwap>
            <motion.div
              key={qi}
              ref={questionRef}
              tabIndex={-1}
              role="group"
              aria-label={`Question ${qi + 1} of ${total}`}
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
              transition={{ duration: reduceMotion ? 0 : 0.3 }}
              className={cn(
                "mt-6 outline-none",
                focusChrome && "max-md:mt-0 max-md:flex max-md:min-h-full max-md:flex-1 max-md:flex-col",
              )}
            >
              {isPicture && cur.options && <PictureMode options={cur.options} onPick={onPickPicture} />}
              {isPairs && cur.pairs && (
                <PairMode pair={cur.pairs[qi]} selected={resp[qi] as string | undefined} onPick={pickPair} />
              )}
              {!isPicture && !isPairs && cur.items && (
                <LikertMode
                  intro={cur.intro || ""}
                  question={cur.items[qi].q}
                  selected={resp[qi] as number | undefined}
                  onPick={pickLikert}
                  scale={cur.scale}
                  anchorEnd={focusChrome}
                />
              )}
            </motion.div>
          </PresenceSwap>
        </div>

        {/* Back / Next. On phones this is a bar pinned to the bottom of the
            screen (the page nav is hidden during a test), clear of the home
            indicator. A single picture question submits on tap, so it has none. */}
        {isLast && pending && canFinish && (
          <p role="status" className="sr-only">
            Showing your results.
          </p>
        )}
        {!isPicture && showBar && (
          <div
            className={cn(
              "mt-8 flex gap-3 border-t border-line/40 pt-4",
              focusChrome &&
                "max-md:mt-0 max-md:shrink-0 max-md:border-ink-200/60 max-md:bg-card max-md:px-4 max-md:pt-3 max-md:pb-[calc(0.75rem+var(--safe-area-bottom))]",
            )}
          >
            <Button
              variant="outline"
              onClick={goBack}
              className={cn(qi === 0 && "invisible", focusChrome && "max-md:flex-1")}
              aria-hidden={qi === 0 ? true : undefined}
              tabIndex={qi === 0 ? -1 : undefined}
            >
              Back
            </Button>
            {(showNext || isLast) && (
              <Button
                variant="primary"
                onClick={() => {
                  clearTimer();
                  if (isLast) {
                    if (canFinish) finish();
                    return;
                  }
                  onNextQuestion();
                }}
                disabled={!answered || (isLast && !canFinish)}
                className={cn("ml-auto", focusChrome && "max-md:flex-[2]")}
              >
                {isLast ? "See results" : "Next"}
              </Button>
            )}
          </div>
        )}
      </Card>

      <ConfirmSheet
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          onBackClick();
        }}
        title="Leave this quiz?"
        description="Your answers so far won't be saved."
        confirmLabel="Leave"
        cancelLabel="Keep going"
        destructive
      />
    </div>
  );
}
