import { Info, LifeBuoy, Lightbulb, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import type { TimelinePoint } from "../../../types/student";
import { ReportBreakdown } from "./ReportBreakdown";
import { ReportNarrative } from "./ReportNarrative";
import { checkinCopy } from "../../../lib/checkinCopy";
import { isWellbeingCheckin } from "../../../lib/wellbeing";
import { fallbackFeedback, fallbackMood, kindForTitle } from "../../discover/insights";

export function ReportInsights({ report, onNavigate }: { report: TimelinePoint; onNavigate?: () => void }) {
  // Check-ins use the same fixed, band-based copy as the result screen, so an
  // old row whose AI text contradicted its score now reads correctly too.
  const scores = report.answers?.scores as Record<string, number> | undefined;
  const copy = scores ? checkinCopy(report.quizTitle, report.score, scores) : null;
  // Strengths, traits, values and the mood picture: without the AI text, the same
  // "What stood out" and "Try this" as the result screen (discover/insights.ts).
  const kind = copy ? null : kindForTitle(report.quizTitle);
  const answers = report.answers as { levels?: string[][] } | null;
  const profileFb = !copy && !report.aiFeedback && kind
    ? kind === "mood"
      ? fallbackMood(report.classification)
      : fallbackFeedback(kind, scores, { topN: kind === "strengths" ? 5 : undefined, levels: answers?.levels })
    : null;
  const shownInsights = report.aiFeedback?.insights?.length ? report.aiFeedback.insights : profileFb?.insights ?? [];
  const moodHeavy = kind === "mood" && report.classification === "Heavy";
  const fb = copy
    ? {
        headline: copy.headline,
        narrative: copy.narrative,
        tip: copy.tip,
        insights: copy.insights,
      }
    : report.aiFeedback;
  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-xs font-black text-ink-800 uppercase tracking-wider mb-4 border-b border-ink-100 pb-2 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-plum" /> Your dimensions
        </h4>
        {copy ? (
          <div className="space-y-4">
            <ReportBreakdown report={report} />
            {copy.insights.length > 0 && (
              <ul className="space-y-2">
                {copy.insights.map((insight, idx) => (
                  <li key={idx} className="text-sm font-medium text-ink-700">{insight}</li>
                ))}
              </ul>
            )}
          </div>
        ) : kind ? (
          <div className="space-y-4">
            <ReportBreakdown report={report} />
            {shownInsights.length > 0 && (
              <ul className="space-y-2">
                {shownInsights.map((insight, idx) => (
                  <li key={idx} className="text-sm font-medium text-ink-700">{insight}</li>
                ))}
              </ul>
            )}
          </div>
        ) : report.aiFeedback?.insights && report.aiFeedback.insights.length > 0 ? (
          <ul className="space-y-2.5">
            {report.aiFeedback.insights.map((insight: string, idx: number) => (
              <li
                key={idx}
                className="flex gap-2.5 items-start text-xs sm:text-sm font-medium text-ink-700 bg-paper-2 p-3.5 rounded-xl border border-ink-100"
              >
                <span className="h-5 w-5 rounded-full bg-plum/10 text-plum flex items-center justify-center text-2xs shrink-0 font-bold mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{insight}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ReportBreakdown report={report} />
        )}
      </div>

      <div className="bg-paper-2 border border-ink-200 rounded-2xl p-5 mt-6">
        <h4 className="text-xs font-black text-ink-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <Info className="h-4 w-4 text-plum" /> What this means
        </h4>
        {fb?.narrative ? (
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm font-bold text-ink-800">
              {fb.headline}
            </p>
            <p className="text-xs sm:text-sm text-ink-600 leading-relaxed font-medium">
              {fb.narrative}
            </p>
            {fb.tip && (
              <p className="text-xs text-plum font-semibold mt-2 bg-plum/5 p-3 rounded-lg border border-plum/10 leading-relaxed flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <b>Tip</b>: {fb.tip}
                </span>
              </p>
            )}
            {copy?.supportFirst && (
              <div className="flex gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
                <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="text-xs font-semibold leading-relaxed">
                  If you need someone right now,{" "}
                  <Link to="/crisis" className="font-bold underline hover:text-rose-900">
                    free helplines are here
                  </Link>
                  . You can also{" "}
                  <Link
                    to="/dashboard?tab=sessionbooking"
                    onClick={onNavigate}
                    className="font-bold underline hover:text-rose-900"
                  >
                    book a time with a counselor
                  </Link>
                  .
                </p>
              </div>
            )}
          </div>
        ) : isWellbeingCheckin(report.quizTitle) ? (
          // The band ladder and its crisis text are written for the wellbeing
          // check-in only. Any other test (Strength & shadow, Mood snapshot...)
          // used to fall through to it and read "Your score of 100 sits in a
          // heavy couple of weeks".
          <ReportNarrative classification={report.classification} score={report.score} />
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm text-ink-600 leading-relaxed font-medium">
              This one is a snapshot of how you answered, not a score to measure yourself by.
            </p>
            {profileFb?.tip && (
              <p className="text-xs text-plum font-semibold bg-plum/5 p-3 rounded-lg border border-plum/10 leading-relaxed flex items-center gap-1.5">
                <Lightbulb className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <b>Tip</b>: {profileFb.tip}
                </span>
              </p>
            )}
          </div>
        )}
        {moodHeavy && (
          <div className="mt-4 flex gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
            <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="text-xs font-semibold leading-relaxed">
              If you need someone right now,{" "}
              <Link to="/crisis" className="font-bold underline hover:text-rose-900">
                free helplines are here
              </Link>
              .
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
