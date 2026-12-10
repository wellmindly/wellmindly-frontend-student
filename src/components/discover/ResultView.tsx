import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Download, LifeBuoy, Printer, Share2, Sparkle } from "lucide-react";
import { dimWords, rankDims, VALUE_DESC } from "./types";
import { isFullyLevel, levelAtCut, rankProfile } from "./rank";
import { dimInfo, fallbackFeedback, fallbackMood, type ProfileKind } from "./insights";
import {
  isWellbeingCheckin,
  displayClassification,
  frequencyLabel,
  frequencyStep,
  displayMaxScore,
  displayQuizTitle,
} from "../../lib/wellbeing";
import type { TestDef, PictureOption, TestTone } from "./types";
import { FeedbackForm } from "./FeedbackForm";
import { checkinCopy, checkinDimWord, isEmotionalCheckin } from "../../lib/checkinCopy";
import { NextSteps } from "./NextSteps";
import { sinceLast, type SinceKind } from "./sinceLast";
import { Button, Card, ProgressBar, Skeleton } from "../ui";
import { useResultInsight } from "../../lib/resultInsight";
import { trackEvent } from "../../lib/analytics";
import { scrollToElement } from "../../lib/a11y";
import {
  canShareImageFiles,
  isShareableResult,
  renderShareCardPng,
  saveCardImage,
  shareCardImage,
  SHARE_SITE,
} from "../../lib/shareCard";
import type { ShareCardSpec } from "../../lib/shareCard";

const STRENGTHS_NARRATIVE =
  "These are the qualities you lead with. Leaning into your signature strengths, on purpose this week, is one of the most reliable ways to feel more like yourself.";
const ARCHETYPE_TIE_NOTE = " A few of your traits sit level for second place, so this is one of a few fits.";

interface ResultViewProps {
  cur: TestDef;
  curId?: string;
  data: {
    resultId?: string | null;
    kind: string;
    scores?: Record<string, number>;
    top?: string[];
    /** Values: groups of values that came out equal. */
    levels?: string[][];
    archetype?: { name: string; desc: string };
    pictureOption?: PictureOption;
    aiFeedback?: { headline: string; narrative: string; tip: string; insights?: string[]; bandSafe?: boolean } | null;
    /** Raw total for the two check-ins, straight from the answers just given. */
    total?: number;
  };
  accent: string;
  accentTo?: string;
  cardRef: React.RefObject<HTMLDivElement | null>;
  reportRef?: React.RefObject<HTMLDivElement | null>;
  onRetake: () => void;
  goTo: (v: 'hub' | 'test' | 'result' | 'results') => void;
  resultsData?: any;
  onComingSoonClick?: (feature: "writemindly" | "talkmindly" | "sessionbooking") => void;
}

export function ResultView({
  cur,
  curId,
  data,
  accent,
  accentTo = cur.accentTo,
  cardRef,
  reportRef,
  onRetake,
  goTo,
  resultsData,
  onComingSoonClick,
}: ResultViewProps) {
  const [showAllAttempts, setShowAllAttempts] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  // Bumped by "Share card" to open the card row (see the section list below).
  const [cardOpens, setCardOpens] = useState(0);
  const ranked = data.scores ? rankDims(data.scores) : [];
  // Words for strengths / traits / values bars: rank within the student's own profile.
  const words = useMemo(() => (data.scores ? dimWords(data.scores) : {}), [data.scores]);

  const isWellbeing = isWellbeingCheckin(cur.title);

  // Only the two overall-scored instruments (Wellbeing check-in, Emotional
  // check-in) produce a number worth showing. The rest submit a placeholder 100
  // and take their denominator from the Quiz row, which is sized from the item
  // count - so Strength & shadow rendered "Score: 100 / 40", a score above its
  // own maximum, under a result whose actual answer is "The Peacemaker".
  //
  // This screen has the TestDef in hand, so it can read `overall` directly. The
  // surfaces that only have a stored row ask `hasRealScore` in lib/wellbeing.ts,
  // which recovers the same answer from the title.
  const instrumentIsScored = cur.overall === true;

  // Filter and sort historical attempts for this test.
  // An exact `r.quizTitle === cur.title` match would have dropped every attempt
  // a student made before the rename - their stored rows still say
  // "PHQ-9 screening" - which would have emptied the score, the band and the
  // trend on this screen. `isWellbeingCheckin` spans both titles.
  const historyAttempts = useMemo(() => {
    if (!resultsData?.timeline) return [];
    const matchesThisTest = isWellbeing
      ? (r: any) => isWellbeingCheckin(r.quizTitle)
      : (r: any) => r.quizTitle === cur.title;
    return resultsData.timeline
      .filter(matchesThisTest)
      .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [resultsData, cur.title, isWellbeing]);

  const displayAttempts = useMemo(() => {
    return [...historyAttempts].reverse();
  }, [historyAttempts]);

  // Compute trend information
  const trendInfo = useMemo(() => {
    const isEmotional = isEmotionalCheckin(cur.title);
    if ((!isWellbeing && !isEmotional) || historyAttempts.length < 2) return null;
    const currentAttempt = historyAttempts[historyAttempts.length - 1];
    const prevAttempt = historyAttempts[historyAttempts.length - 2];

    if (currentAttempt.score !== undefined && prevAttempt.score !== undefined) {
      const diff = currentAttempt.score - prevAttempt.score;
      if (diff === 0) return `Same score as your last check-in.`;
      // Wellbeing check-in: higher means more hard days. Emotional check-in:
      // higher means a better couple of weeks.
      const better = isWellbeing ? diff < 0 : diff > 0;
      const pts = `${Math.abs(diff)} ${Math.abs(diff) === 1 ? "point" : "points"}`;
      return better
        ? `${diff > 0 ? "Up" : "Down"} ${pts} since your last check-in. A little lighter than last time.`
        : `${diff > 0 ? "Up" : "Down"} ${pts} since your last check-in. A bit heavier than last time, worth noticing, not panicking about.`;
    }
    return null;
  }, [historyAttempts, isWellbeing, cur.title]);

  // "Since last time" for the Discover quizzes: this result against the previous
  // one of the same quiz, from the scores stored with each. Check-ins have their
  // own trend line above.
  const sinceNotes = useMemo(() => {
    const kind: SinceKind | null =
      data.kind === "strengths" || data.kind === "bigfive" || data.kind === "values"
        ? data.kind
        : data.kind === "picture"
          ? "picture"
          : null;
    if (!kind || cur.overall) return [];
    const earlier = historyAttempts.filter((a: any) => !data.resultId || a.id !== data.resultId);
    const prev = earlier[earlier.length - 1];
    if (!prev) return [];
    const pa = prev.answers ?? {};
    return sinceLast(
      kind,
      { scores: data.scores, top: data.top, label: data.pictureOption?.label },
      { scores: pa.scores, top: pa.top, label: prev.classification ?? pa.label },
    );
  }, [data.kind, data.scores, data.top, data.pictureOption, data.resultId, historyAttempts, cur.overall]);

  // Fixed, band-based copy for the two check-ins. The score decides the tone;
  // the AI never writes the headline here (see lib/checkinCopy.ts).
  const copy = useMemo(() => {
    if (!data.scores || !cur.overall) return null;
    const total =
      data.total ?? historyAttempts[historyAttempts.length - 1]?.score ?? 0;
    return checkinCopy(cur.title, total, data.scores);
  }, [cur.title, cur.overall, data.scores, data.total, historyAttempts]);
  const checkinTotal = data.total ?? historyAttempts[historyAttempts.length - 1]?.score;
  const checkinMax = cur.items
    ? cur.items.length * (cur.scale ? Math.max(...cur.scale.map((x) => x[1])) : 5)
    : undefined;
  // At most one AI line, and only when the server says it was written knowing
  // the band (older rows and other tests never qualify).
  const extraInsight =
    copy && data.aiFeedback?.bandSafe ? data.aiFeedback.insights?.[0] : undefined;
  // Without the AI paragraph, "What stood out" and "Try this next" are built
  // from where this student's own dimensions sit (discover/insights.ts).
  const profileKind: ProfileKind | null =
    data.kind === "strengths" || data.kind === "bigfive" || data.kind === "values" ? data.kind : null;
  const fallback = useMemo(() => {
    if (copy || data.aiFeedback) return null;
    if (profileKind) return fallbackFeedback(profileKind, data.scores, { topN: cur.topN, levels: data.levels });
    if (data.kind === "picture") return fallbackMood(data.pictureOption?.label);
    return null;
  }, [copy, data.aiFeedback, data.kind, data.scores, data.levels, data.pictureOption, profileKind, cur.topN]);
  const insights = copy
    ? [...copy.insights, ...(extraInsight ? [extraInsight] : [])]
    : data.aiFeedback?.insights ?? fallback?.insights ?? [];
  const tipText = copy
    ? copy.tip
    : data.aiFeedback?.tip || cur.types?.[data.top?.[0] || ""]?.tip || fallback?.tip;
  // Every dimension the same: there is no ranking to show or to share.
  const fullyLevel = data.scores && profileKind ? isFullyLevel(rankProfile(data.scores)) : false;
  const topLevel = data.levels?.find((g) => data.top?.[0] && g.includes(data.top[0]));
  const secondLevel = data.levels?.find((g) => data.top?.[1] && g.includes(data.top[1]) && !g.includes(data.top?.[0] ?? ""));
  const nameList = (xs: string[]) => (xs.length <= 1 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const archetypeTie = data.scores && data.kind === "bigfive" && !fullyLevel ? levelAtCut(rankProfile(data.scores), 2) : null;

  // The words that are on screen when there is no AI paragraph, as plain text,
  // so the PDF carries the same result and not "Open WellMindly to see it".
  const plainLead = (): { headline?: string; narrative?: string } => {
    if (data.aiFeedback) return { headline: data.aiFeedback.headline, narrative: data.aiFeedback.narrative };
    if (data.kind === "picture" && data.pictureOption) {
      return { headline: `${data.pictureOption.label}.`, narrative: `Noted. Today felt ${data.pictureOption.label.toLowerCase()}. The pattern across days tells the real story.` };
    }
    if (data.kind === "values" && data.top) {
      return topLevel
        ? { headline: `${nameList(topLevel)} sit level for you.`, narrative: "These came out equal, so no single value leads. Each is a real part of what matters to you." }
        : { headline: `You lead with ${data.top[0]}.`, narrative: [VALUE_DESC[data.top[0]], data.top[1] ? `Second: ${data.top[1]}. ${VALUE_DESC[data.top[1]] ?? ""}` : ""].filter(Boolean).join(" ") };
    }
    if (data.kind === "strengths" && data.top) {
      return fullyLevel
        ? { headline: "Your strengths sit level.", narrative: "You answered every strength the same way, so there is no top five to show. That is a real answer." }
        : { headline: `Your top strengths: ${data.top.join(", ")}.`, narrative: STRENGTHS_NARRATIVE };
    }
    if (data.kind === "type" && data.top) {
      return { headline: `${cur.reveal || "You're"} ${data.top[0]}.`, narrative: cur.types?.[data.top[0]]?.desc };
    }
    if (data.kind === "bigfive" && data.archetype) {
      return { headline: `You're ${data.archetype.name}.`, narrative: data.archetype.desc + (archetypeTie ? ARCHETYPE_TIE_NOTE : "") };
    }
    return {};
  };

  // "Your summary": asked for when the result is saved, and never for the mood
  // picture or a result that leads with support (the server decides too).
  const insightState = useResultInsight(
    data.resultId,
    !!data.resultId && data.kind !== "picture" && !copy?.supportFirst,
  );
  const insight = insightState.status === "ready" ? insightState.insight : null;

  const savePdf = async () => {
              const { downloadAssessmentPdf } = await import("./assessmentPdf");
              await downloadAssessmentPdf({
                title: cur.title,
                category: cur.tag?.split(" · ")[0],
                // Only the two check-ins have a real total; the rest post a
                // placeholder 100, so no score is printed for them.
                score: copy && typeof checkinTotal === "number" ? checkinTotal : undefined,
                maxScore: copy ? checkinMax : undefined,
                lowerIsBetter: isWellbeing,
                classification: copy?.label,
                headline: copy?.headline ?? plainLead().headline,
                narrative: copy?.narrative ?? plainLead().narrative,
                tip: tipText,
                insights,
                aiSummary: insight?.summary,
                aiNoticing: insight?.noticing,
                dimensions: ranked.length ? ranked : undefined,
                dimensionWord: (name: string, v: number) =>
                  isWellbeing ? frequencyLabel(v) : data.kind === "checkin" ? checkinDimWord(v) : words[name] ?? "",
              });
              trackEvent("report_downloaded");
              // downloadAssessmentPdf already produces the file (browser download on
              // web, OS share sheet on native). The old window.print() ran a second,
              // redundant browser print dialog on top of it - and did nothing useful
              // in the Android WebView. Removed so one tap = one clear action.
            };

  // What every layout's "Your card" needs besides its own words.
  const cardProps = (resultKind: string) => ({
    accent,
    accentTo,
    cardRef,
    quizId: curId,
    shareable: isShareableResult(cur, resultKind) && !fullyLevel,
  });

  // Each layout answers with a lead (the headline, always visible) and sections
  // (everything else, one line each until opened).
  type Section = { id: string; title: string; node: React.ReactNode; open?: boolean };
  const renderContent = (): { lead: React.ReactNode; notice?: React.ReactNode; sections: Section[] } | null => {
    if (data.kind === 'picture' && data.pictureOption) {
      const opt = data.pictureOption;
      return { sections: [], notice: isHeavyMood(data.pictureOption) ? <SupportNotice /> : undefined, lead: (
        <div className="space-y-5">
          <div
            className="mx-auto mb-6 h-20 w-20 rounded-full shadow-md"
            style={{ background: `linear-gradient(140deg, ${opt.c1}, ${opt.c2})` }}
          />
          <ResultHeadline
            className="text-center"
            headline={data.aiFeedback ? data.aiFeedback.headline : `${opt.label}.`}
            narrative={
              data.aiFeedback ? (
                data.aiFeedback.narrative
              ) : (
                <>
                  Noted. Today felt <b className="font-bold text-plum-500">{opt.label.toLowerCase()}</b>. It's saved in <Link to="/dashboard?tab=assessments" className="font-semibold underline hover:text-plum-700">My results</Link>. The pattern across days tells the real story.
                </>
              )
            }
          />
        </div>
      ) };
    }

    // 2. Values results layout
    if (data.kind === 'values' && data.top) {
      return { lead: (
          <ResultHeadline
            headline={
              data.aiFeedback ? (
                data.aiFeedback.headline
              ) : (
                topLevel ? (
                  <>
                    <em className="italic text-plum-500">{nameList(topLevel)}</em> sit level for you.
                  </>
                ) : (
                  <>
                    You lead with <em className="italic text-plum-500">{data.top[0]}</em>.
                  </>
                )
              )
            }
            narrative={data.aiFeedback ? data.aiFeedback.narrative : topLevel ? 'These came out equal, so no single value leads. Each is a real part of what matters to you.' : (VALUE_DESC[data.top[0]] || '')}
          />
      ), sections: [
        ...(!data.aiFeedback && data.top[1] && !topLevel ? [{ id: 'second', title: 'Your second value', node: (
            <InsightBlock
              borderColor="var(--color-plum-500)"
              label="Your second value"
              text={
                <>
                  <b className="font-bold text-ink-900">{data.top[1]}</b>: {VALUE_DESC[data.top[1]] || ''}
                  {secondLevel ? ` ${nameList(secondLevel)} came out level for second place.` : ''}
                </>
              }
            />
        ) }] : []),
        ...(data.scores ? [{ id: 'ranking', title: 'All six values', open: true, node: <RankingPanel bare title="All six values" ranked={ranked} words={words} info="values" tone={cur.tone} /> }] : []),
        { id: 'card', title: 'Your card', node: (
          <ResultCard
            spec={{ label: 'What matters most', lines: data.top, footer: 'WellMindly · Discover' }}
            {...cardProps(data.kind)}
          />
        ) },
      ] };
    }

    // 3. Signature strengths layout
    if (data.kind === 'strengths' && data.top && data.scores) {
      return { lead: (
          <ResultHeadline
            headline={
              data.aiFeedback ? (
                data.aiFeedback.headline
              ) : (
                fullyLevel ? (
                  <>
                    Your strengths <em className="italic text-plum-500">sit level.</em>
                  </>
                ) : (
                  <>
                    Your top <em className="italic text-plum-500">strengths.</em>
                  </>
                )
              )
            }
            narrative={
              data.aiFeedback
                ? data.aiFeedback.narrative
                : fullyLevel
                  ? "You answered every strength the same way, so there is no top five to show. That is a real answer."
                  : STRENGTHS_NARRATIVE
            }
          />
      ), sections: [
        { id: 'ranking', title: 'Your 12 strengths', open: true, node: <RankingPanel bare title="Your 12 strengths" ranked={ranked} words={words} info="strengths" tone={cur.tone} isWellbeing={isWellbeing} /> },
        ...(fullyLevel ? [] : [{ id: 'card', title: 'Your card', node: (
          <ResultCard
            spec={{ label: 'My signature strengths', lines: data.top, footer: 'WellMindly · Discover' }}
            {...cardProps(data.kind)}
          />
        ) }]),
      ] };
    }

    // 4. Character archetype / Type layout
    if (data.kind === 'type' && data.top && data.scores) {
      const topType = data.top[0];
      const typeInfo = cur.types?.[topType];
      return { lead: (
          <ResultHeadline
            headline={
              data.aiFeedback ? (
                data.aiFeedback.headline
              ) : (
                <>
                  {cur.reveal || 'You’re'} <em className="italic text-plum-500">{topType}</em>.
                </>
              )
            }
            narrative={data.aiFeedback ? data.aiFeedback.narrative : (typeInfo?.desc || '')}
          />
      ), sections: [
        ...(!data.aiFeedback && (typeInfo?.a || typeInfo?.b) ? [{ id: 'more', title: 'More about this', node: (
          <div className="space-y-3">
            {typeInfo?.a && <InsightBlock borderColor="var(--color-teal-700)" label={typeInfo.a.label} text={typeInfo.a.text} />}
            {typeInfo?.b && <InsightBlock borderColor="var(--color-coral-700)" label={typeInfo.b.label} text={typeInfo.b.text} />}
          </div>
        ) }] : []),
        { id: 'ranking', title: 'How it broke down', open: true, node: <RankingPanel bare title="How it broke down" ranked={ranked} words={words} tone={cur.tone} isWellbeing={isWellbeing} /> },
        ...(cur.card ? [{ id: 'card', title: 'Your card', node: (
          <ResultCard
            spec={{ label: cur.cardLabel || 'My result', headline: topType, footer: `${typeInfo?.tag || cur.title} · WellMindly` }}
            {...cardProps(data.kind)}
          />
        ) }] : []),
      ] };
    }

    // 5. Big Five personality layout
    if (data.kind === 'bigfive' && data.archetype && data.scores) {
      const arch = data.archetype;
      return { lead: (
          <ResultHeadline
            headline={
              data.aiFeedback ? (
                data.aiFeedback.headline
              ) : (
                <>
                  You're <em className="italic text-plum-500">{arch.name}</em>.
                </>
              )
            }
            narrative={data.aiFeedback ? data.aiFeedback.narrative : arch.desc + (archetypeTie ? ARCHETYPE_TIE_NOTE : '')}
          />
      ), sections: [
        { id: 'ranking', title: 'Your five traits', open: true, node: <RankingPanel bare title="Your five traits" ranked={ranked} words={words} info="bigfive" tone={cur.tone} isWellbeing={isWellbeing} /> },
        { id: 'card', title: 'Your card', node: (
          <ResultCard
            spec={{ label: 'My personality archetype', headline: arch.name, footer: 'WellMindly · Discover' }}
            {...cardProps(data.kind)}
          />
        ) },
      ] };
    }

    // 6/7. The two check-ins (kind "phq9" = Wellbeing check-in, kept as a
    // persisted discriminant; kind "checkin" = Emotional check-in). One layout:
    // band chip + score, then fixed copy for that band (lib/checkinCopy.ts).
    if ((data.kind === 'phq9' || data.kind === 'checkin') && data.scores && copy) {
      const chipTone =
        copy.band === 'steady' ? 'text-sage-700 bg-sage-50 border-sage-200'
        : copy.band === 'okay' ? 'text-gold-700 bg-gold-50 border-gold-200'
        : copy.band === 'low' ? 'text-coral-700 bg-coral-50 border-coral-200'
        : 'text-rose-700 bg-rose-50 border-rose-200';
      return { lead: (
        <div className="space-y-5">
          <div className="flex items-end justify-between gap-4 rounded-2xl border border-ink-200/70 bg-ink-50 p-3 sm:p-4">
            <div>
              <span className="mb-1.5 block text-2xs font-bold uppercase tracking-widest text-ink-500">
                Where this sits
              </span>
              <span className={`inline-flex items-center rounded-xl border px-3 py-1.5 text-xs font-bold ${chipTone}`}>
                {copy.label}
              </span>
            </div>
            {typeof checkinTotal === 'number' && checkinMax ? (
              <div className="text-right">
                <div className="flex items-baseline gap-1">
                  <span className="text-3xl font-black tracking-tighter text-ink-900">{checkinTotal}</span>
                  <span className="text-sm font-bold text-ink-500">/ {checkinMax}</span>
                </div>
                <span className="whitespace-nowrap text-2xs font-semibold text-ink-500">
                  {isWellbeing ? 'lower is lighter' : 'higher is better'}
                </span>
              </div>
            ) : null}
          </div>

          <ResultHeadline headline={copy.headline} narrative={copy.narrative} />

        </div>
      ), notice: copy.supportFirst ? <SupportNotice /> : null,
      sections: [
        { id: 'ranking', title: 'Your dimensions', open: true, node: <RankingPanel bare title="Your dimensions" ranked={ranked} words={words} tone={cur.tone} isWellbeing={isWellbeing} emotional={data.kind === 'checkin'} /> },
      ] };
    }

    return null;
  };

  const content = renderContent();
  const allSections: Array<{ id: string; title: string; node: React.ReactNode; open?: boolean }> = [
    ...(content?.sections ?? []),
    ...(insights.length > 0
      ? [{
          id: 'stood-out',
          title: 'What stood out',
          open: true,
          node: (
            <ul className="space-y-3 text-sm font-medium text-ink-600">
              {insights.map((ins, idx) => (
                <li key={idx} className="flex items-start gap-3 leading-relaxed">
                  <Sparkle className="mt-0.5 h-4 w-4 shrink-0 text-plum-500" aria-hidden="true" />
                  <span>{ins}</span>
                </li>
              ))}
            </ul>
          ),
        }]
      : []),
    ...(sinceNotes.length > 0
      ? [{
          id: 'since-last',
          title: 'Since last time',
          open: true,
          node: (
            <ul className="space-y-2 text-sm font-medium text-ink-600">
              {sinceNotes.map((n, i) => (
                <li key={i} className="leading-relaxed">{n}</li>
              ))}
            </ul>
          ),
        }]
      : []),
    ...(tipText
      ? [{ id: 'try-next', title: 'Try this next', node: <InsightBlock borderColor={accent} label="Try this next" text={tipText} /> }]
      : []),
  ];

  const hasCard = allSections.some((sec) => sec.id === 'card');
  const cardShareable = hasCard && isShareableResult(cur, data.kind) && !fullyLevel;
  const openCard = () => {
    setCardOpens((n) => n + 1);
    // After the row has mounted open: bring it into view (instantly under reduced motion).
    window.setTimeout(() => scrollToElement(document.getElementById('result-sec-card'), { block: 'center' }), 0);
  };

  return (
    <Card
      ref={reportRef}
      id="printable-report-card"
      padding="sm"
      elevation="floating"
      className="space-y-3 overflow-hidden sm:space-y-4 sm:p-6"
    >
      {/* Printable page header */}
      <div className="mb-6 hidden border-b border-ink-200 pb-4 print:block">
        <h1 className="font-display text-2xl font-bold text-ink-900">WellMindly</h1>
        <p className="text-xs font-bold uppercase tracking-wider text-ink-500">{displayQuizTitle(cur.title)} Assessment Report</p>
      </div>

      {/* category badge */}
      <div className="no-print flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent }} />
          <span className="text-xs font-bold uppercase tracking-wider text-ink-500">{displayQuizTitle(cur.title)}</span>
        </div>
        <span className="hidden rounded-full border border-line bg-paper-2 px-3 py-1 text-2xs font-bold text-ink-500 sm:inline">
          {cur.tag || '~2 min'}
        </span>
      </div>

      {/* The answer comes first: headline, then the two things a student does with it. */}
      {content?.lead}

      {/* Done is the main action. Sharing the card leads when there is one to
          share; a PDF is a report idea, so it sits at the bottom (see below). */}
      <div className="no-print flex gap-2.5">
        {cardShareable && (
          <Button
            variant="secondary"
            className="flex-1"
            onClick={openCard}
            leadingIcon={<Share2 className="h-4 w-4" />}
          >
            Share card
          </Button>
        )}
        <Button className="flex-1" onClick={() => goTo('hub')}>
          Done
        </Button>
      </div>

      {content?.notice}

      {insightState.status !== "hidden" && <YourSummary state={insightState} />}

      {/* Everything else, one line each until opened. */}
      {allSections.length > 0 && (
        <div className="divide-y divide-ink-200/70 rounded-2xl border border-ink-200/70 bg-card">
          {allSections.map((sec) => (
            <ResultSection
              // "Share card" reopens the card row: a new key mounts it open.
              key={sec.id === 'card' ? `card-${cardOpens}` : sec.id}
              id={sec.id}
              title={sec.title}
              defaultOpen={sec.open || (sec.id === 'card' && cardOpens > 0)}
            >
              {sec.node}
            </ResultSection>
          ))}
        </div>
      )}

      {/* One next step */}
      {onComingSoonClick && (
        <NextSteps supportFirst={!!copy?.supportFirst || isHeavyMood(data.pictureOption)} onOpen={onComingSoonClick} />
      )}

      {/* A one-tap mood pick is not a report, so it gets no PDF. */}
      {data.kind !== "picture" && (
        <div className="no-print">
          <Button variant="ghost" size="sm" onClick={savePdf} leadingIcon={<Printer className="h-4 w-4" />}>
            Save as PDF
          </Button>
        </div>
      )}

      {/* Was this helpful? */}
      {data.resultId && <FeedbackForm resultId={data.resultId} />}

      {/* Trajectory History Timeline */}
      {historyAttempts.length > 0 && (
        <Card elevation="sunken" padding="md" className="no-print space-y-4">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-expanded={showHistory}
            className="flex w-full items-center justify-between gap-3 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-plum-500/12 rounded-lg"
          >
            <span className="text-sm font-semibold text-ink-800">
              Your past results
              <span className="ml-2 text-xs font-medium text-ink-500">
                {historyAttempts.length} {historyAttempts.length === 1 ? 'time' : 'times'}
              </span>
            </span>
            <ChevronDown className={`h-4 w-4 text-ink-500 transition-transform ${showHistory ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {showHistory && (<>

          {(trendInfo || sinceNotes.length > 0) && (
            <p className="rounded-xl border border-plum-100 bg-plum-50 p-3.5 text-sm font-semibold italic leading-relaxed text-ink-600">
              {trendInfo ?? sinceNotes.join(" ")}
            </p>
          )}

          <div className="relative space-y-5 border-l-2 border-line py-2 pl-6">
            {(showAllAttempts ? displayAttempts : displayAttempts.slice(0, 5)).map((att: any, idx: number) => {
              const d = new Date(att.date);
              const isLatest = idx === 0;
              const originalIdx = historyAttempts.length - 1 - idx;
              const prevAtt = originalIdx > 0 ? historyAttempts[originalIdx - 1] : null;
              const diff = prevAtt && att.score !== undefined && prevAtt.score !== undefined
                ? att.score - prevAtt.score
                : null;

              // Direction matters: on this instrument a LOWER score is the
              // better week, the opposite of every other test here. This read
              // `cur.title.includes("phq")`, which the rename turns false - and
              // a false value silently flips the arrow, so a student getting
              // worse would have been shown "improving".
              const isImprovement = diff !== null && (isWellbeing ? diff < 0 : diff > 0);
              const isWorse = diff !== null && (isWellbeing ? diff > 0 : diff < 0);
              return (
                <div key={att.id || idx} className="relative">
                  {/* Timeline Dot */}
                  <div className={`absolute left-[-31px] top-1.5 h-2.5 w-2.5 rounded-full border-2 bg-card ${isLatest ? 'border-plum-500 scale-125 shadow-md shadow-plum-500/20' : 'border-ink-200'}`} />

                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold leading-tight text-ink-900">
                        {displayClassification(att.quizTitle, att.classification, att.score) ||
                          'Completed'}
                        {isLatest && <span className="ml-2.5 rounded-full bg-plum-500 px-2 py-0.5 text-2xs font-bold uppercase tracking-wider text-on-primary">Latest</span>}
                      </p>
                      <p className="mt-0.5 text-2xs font-semibold text-ink-500">
                        {d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                    {instrumentIsScored && typeof att.score === 'number' && displayMaxScore(att.quizTitle, att.maxScore) > 0 && att.score <= displayMaxScore(att.quizTitle, att.maxScore) && (
                      <span className="flex items-center gap-1.5 rounded-lg border border-line bg-paper-2 px-2.5 py-0.5 text-xs font-bold text-ink-600">
                        Score: {att.score} / {displayMaxScore(att.quizTitle, att.maxScore)}
                        {diff !== null && diff !== 0 && (
                          <span className={`rounded px-1.5 py-0.5 text-2xs font-bold ${
                            isImprovement ? 'border border-sage-200 bg-sage-50 text-sage-700' :
                            isWorse ? 'border border-rose-200 bg-rose-50 text-rose-700' :
                            'border border-ink-200 bg-ink-50 text-ink-600'
                          }`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {displayAttempts.length > 5 && (
            <div className="flex justify-center border-t border-line pt-2">
              <Button variant="ghost" size="sm" onClick={() => setShowAllAttempts(!showAllAttempts)}>
                {showAllAttempts ? "Show less" : `Show all attempts (${displayAttempts.length})`}
              </Button>
            </div>
          )}
          </>)}
        </Card>
      )}

      <div className="no-print flex justify-center border-t border-line/40 pt-3">
        <Button variant="ghost" onClick={onRetake}>Take again</Button>
      </div>
    </Card>
  );
}

// ─── Layout Helper: "Your summary" (AI) ───────────────────────────
function YourSummary({ state }: { state: Exclude<ReturnType<typeof useResultInsight>, { status: "hidden" }> }) {
  return (
    <section
      aria-labelledby="your-summary-title"
      aria-busy={state.status === "loading"}
      className="no-print space-y-3 rounded-2xl border border-ink-200/70 bg-paper-2 p-4 sm:p-5"
    >
      <h3 id="your-summary-title" className="text-xs font-bold uppercase tracking-widest text-ink-600">
        Your summary
      </h3>
      {state.status === "loading" ? (
        <div className="space-y-2.5" role="status" aria-label="Writing your summary">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : (
        <>
          <p className="text-sm font-medium leading-relaxed text-ink-700 sm:text-base">{state.insight.summary}</p>
          {state.insight.noticing.length > 0 && (
            <div>
              <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-ink-500">Worth noticing</h4>
              <ul className="space-y-2 text-sm font-medium text-ink-600">
                {state.insight.noticing.map((n) => (
                  <li key={n} className="flex items-start gap-3 leading-relaxed">
                    <Sparkle className="mt-0.5 h-4 w-4 shrink-0 text-plum-500" aria-hidden="true" />
                    <span>{n}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <p className="text-xs font-medium leading-relaxed text-ink-500">
        Written by AI from your answers. A reflection, not a diagnosis.
      </p>
    </section>
  );
}

// ─── Layout Helper: Headline + Narrative ──────────────────────────
/** The headline + narrative pair every result layout opens with. */
function ResultHeadline({
  headline,
  narrative,
  className,
}: {
  headline: React.ReactNode;
  narrative: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <h2 className="font-display text-xl font-semibold leading-tight text-ink-900 sm:text-2xl">
        {headline}
      </h2>
      <p className="mt-1.5 text-sm font-medium leading-relaxed text-ink-600 sm:text-base">
        {narrative}
      </p>
    </div>
  );
}

// ─── Layout Helper: Inset Ranking Panel ────────────────────────────
/** The inset "here is how it broke down" panel. Five layouts render one. */
function RankingPanel({
  title,
  ranked,
  tone,
  isWellbeing,
  emotional,
  words,
  info,
  bare = false,
}: {
  bare?: boolean;
  title: string;
  ranked: [string, number][];
  tone: TestTone;
  isWellbeing?: boolean;
  emotional?: boolean;
  /** Word per dimension (strengths / traits / values): where it sits in this profile. */
  words?: Record<string, string>;
  /** Which glossary explains each dimension. */
  info?: ProfileKind;
}) {
  const bars = (
      <div className="flex flex-col gap-4">
        {ranked.map(([label, value]) => {
          const dim = info ? dimInfo(info, label) : undefined;
          return (
            <div key={label}>
              <ProgressBar
                size="md"
                value={value}
                tone={dimTone(value, isWellbeing, tone)}
                label={label}
                valueText={isWellbeing ? frequencyLabel(value) : emotional ? checkinDimWord(value) : words?.[label] ?? ""}
              />
              {dim && (
                <p className="mt-1.5 text-xs leading-relaxed text-ink-600">
                  {dim.what} <span className="text-ink-500">{dim.student}</span>
                </p>
              )}
            </div>
          );
        })}
      </div>
  );
  if (bare) return bars;
  return (
    <Card elevation="sunken" padding="md">
      <p className="mb-4 border-b border-line/45 pb-2 text-xs font-bold uppercase tracking-widest text-ink-600">
        {title}
      </p>
      {bars}
    </Card>
  );
}

// ─── Layout Helper: one expandable line ────────────────────────────
function ResultSection({ id, title, children, defaultOpen = false }: { id: string; title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section>
      <h3>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={`result-sec-${id}`}
          className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-4 text-left text-sm font-semibold text-ink-800 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-plum-400"
        >
          {title}
          <ChevronDown className={`h-4 w-4 shrink-0 text-ink-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div id={`result-sec-${id}`} className="px-4 pb-4">
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * The wellbeing check-in colours its bars by severity, not by the test's own
 * ramp: more of these days is a warmer bar. Every other test uses the ramp.
 * Replaces the legacy 4-tier severity bar with design system tone ramps.
 */
function dimTone(value: number, isWellbeing: boolean | undefined, fallback: TestTone): TestTone {
  if (!isWellbeing) return fallback;
  // Same four answers as frequencyLabel, so a bar's colour and its word agree.
  return (["sage", "gold", "rose", "coral"] as const)[frequencyStep(value)];
}

/** The one Mood snapshot picture that leads with support. */
function isHeavyMood(opt?: PictureOption | null): boolean {
  return opt?.label === "Heavy";
}

/**
 * The support step: shown when a result leads with support (a check-in whose
 * answers say so, or a Heavy mood). Helplines and a counselor, in plain words.
 * The counselor card sits in "next step" right below.
 */
function SupportNotice() {
  return (
    <div className="flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800" data-testid="support-notice">
      <LifeBuoy className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="text-sm leading-relaxed">
        You don't have to wait until it gets worse to talk to someone. A counselor is
        a tap away below, and if you need someone right now,{" "}
        <Link to="/crisis" className="font-semibold underline hover:text-rose-900">
          free helplines are here
        </Link>
        .
      </p>
    </div>
  );
}

// ─── Layout Helper: the result card, and its Share button ──────────
/**
 * The card as shown on the page, drawn from the same spec the shared picture
 * is drawn from (lib/shareCard.ts), with Share / Save image underneath when
 * the result is one that is meant to be posted.
 */
function ResultCard({
  spec,
  accent,
  accentTo,
  cardRef,
  quizId,
  shareable,
}: {
  spec: ShareCardSpec;
  accent: string;
  accentTo?: string;
  cardRef: React.RefObject<HTMLDivElement | null>;
  quizId?: string;
  shareable: boolean;
}) {
  return (
    <div className="space-y-3">
      <ShareCard accent={accent} accentTo={accentTo} cardRef={cardRef}>
        <h3 className="mb-3 font-display text-xs font-bold uppercase tracking-[0.16em]">
          {spec.label}
        </h3>
        {spec.lines ? (
          <div className="flex flex-col gap-2.5">
            {spec.lines.map((s, i) => (
              <div key={s} className="flex items-center gap-3 text-base font-bold">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-on-primary/20 text-xs font-bold">
                  {i + 1}
                </span>
                {s}
              </div>
            ))}
          </div>
        ) : (
          <p className="mb-3 font-display text-4xl font-bold leading-tight">{spec.headline}</p>
        )}
        <p className="mt-5 text-2xs font-bold uppercase tracking-wider">{spec.footer}</p>
      </ShareCard>
      {shareable && <CardShareActions spec={spec} accent={accent} accentTo={accentTo} quizId={quizId} />}
    </div>
  );
}

function CardShareActions({
  spec,
  accent,
  accentTo,
  quizId,
}: {
  spec: ShareCardSpec;
  accent: string;
  accentTo?: string;
  quizId?: string;
}) {
  const [canShare] = useState(() => canShareImageFiles());
  const [busy, setBusy] = useState<"share" | "save" | null>(null);
  const [note, setNote] = useState("");

  // Draw the picture as soon as the card is on screen (this mounts when the
  // "Your card" row is opened), so a tap on Share can call the share sheet
  // straight away. Waiting for fonts and drawing after the tap can lose the
  // browser's "user gesture" on iOS Safari, and the share is then refused.
  const pngRef = useRef<Promise<Blob> | null>(null);
  const prepare = () => {
    if (!pngRef.current) {
      const p = renderShareCardPng(spec, accent, accentTo);
      pngRef.current = p;
      p.catch(() => {
        if (pngRef.current === p) pngRef.current = null; // retry on tap
      });
    }
    return pngRef.current;
  };
  useEffect(() => {
    pngRef.current = null; // a different card: draw again
    prepare().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.label, spec.footer, spec.headline, spec.lines?.join("|"), accent, accentTo]);

  const run = async (mode: "share" | "save") => {
    if (busy) return;
    setBusy(mode);
    setNote("");
    try {
      const blob = await prepare();
      if (mode === "save") {
        saveCardImage(blob, spec);
        setNote("Image saved. Check your downloads.");
        trackEvent("result_card_shared", { feature_id: quizId, method: "download" });
        return;
      }
      const { outcome, method } = await shareCardImage(blob, spec);
      if (outcome === "saved") setNote("Image saved. Check your downloads.");
      if (outcome !== "cancelled") trackEvent("result_card_shared", { feature_id: quizId, method });
    } catch {
      setNote("Couldn't make the image. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="no-print space-y-2">
      <div className="flex gap-2.5">
        <Button
          className="flex-1"
          loading={busy === (canShare ? "share" : "save")}
          disabled={busy !== null}
          onClick={() => run(canShare ? "share" : "save")}
          leadingIcon={canShare ? <Share2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
        >
          {canShare ? "Share" : "Save image"}
        </Button>
        {canShare && (
          <Button
            variant="outline"
            className="flex-1"
            loading={busy === "save"}
            disabled={busy !== null}
            onClick={() => run("save")}
            leadingIcon={<Download className="h-4 w-4" />}
          >
            Save image
          </Button>
        )}
      </div>
      <p className="text-xs font-medium leading-relaxed text-ink-500">
        The picture is just this card and {SHARE_SITE}. No name, no scores.
      </p>
      <p role="status" aria-live="polite" className="min-h-4 text-xs font-semibold text-ink-600">
        {note}
      </p>
    </div>
  );
}

// ─── Layout Helper: Share Card Surface ───────────────────────────
function ShareCard({
  accent,
  accentTo,
  children,
  cardRef,
}: {
  accent: string;
  accentTo?: string;
  children: React.ReactNode;
  cardRef: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      ref={cardRef}
      className="relative overflow-hidden rounded-2xl p-6 text-on-primary shadow-xl sm:p-8"
      style={{ background: `linear-gradient(135deg, ${accent}, ${accentTo || accent})` }}
    >
      {children}
    </div>
  );
}

// ─── Layout Helper: Insight Block ──────────────────────────────────
function InsightBlock({
  borderColor,
  label,
  text,
}: {
  borderColor: string;
  label: React.ReactNode;
  text: React.ReactNode;
}) {
  return (
    <div
      className="my-3 rounded-r-xl border-y border-r border-line border-l-3 bg-paper-2 p-5 text-sm font-medium text-ink-600 shadow-sm"
      style={{ borderColor }}
    >
      <h4 className="mb-1 text-xs font-bold uppercase tracking-wider" style={{ color: borderColor }}>
        {label}
      </h4>
      {text}
    </div>
  );
}
