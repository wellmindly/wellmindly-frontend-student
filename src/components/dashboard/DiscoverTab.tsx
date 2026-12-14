import { HubView } from "../discover/HubView";
import { TestView, isComplete } from "../discover/TestView";
import { useInnerBack } from "../../lib/innerBack";
import { ResultView } from "../discover/ResultView";
import { TESTS, HUB_TAGLINE, completedTestIds } from "../discover/types";
import type { PictureOption } from "../discover/types";
import type { DiscoverResultData } from "../../hooks/useDashboard";
import type { RefObject } from "react";
import { cn } from "../../lib/cn";
import { capitalize, countWord } from "../../lib/format";
import { TAB_LABELS } from "./navLabels";
import { InteractiveQuizLoader } from "../discover/InteractiveQuizLoader";

interface DiscoverTabProps {
  discoverView: "hub" | "test" | "result" | "results";
  setDiscoverView: (view: "hub" | "test" | "result" | "results") => void;
  curDiscoverId: string | null;
  discoverQi: number;
  setDiscoverQi: (qi: number) => void;
  discoverResp: (number | string)[];
  discoverResultData: DiscoverResultData | null;
  startDiscoverTest: (id: string) => void;
  finishDiscoverTest: (id: string, test: any, responses: (number | string)[]) => void;
  answerDiscoverLikert: (val: number) => void;
  answerDiscoverPair: (val: string) => void;
  answerDiscoverPicture: (opt: PictureOption) => void;
  cardRef: RefObject<HTMLDivElement | null>;
  reportRef: RefObject<HTMLDivElement | null>;
  discoverLoading: boolean;
  resultsData: any;
  onComingSoonClick: (feature: "writemindly" | "talkmindly" | "sessionbooking") => void;
  onSwitchToAssessments: () => void;
  isCheckinMode?: boolean;
  onBackToOverview?: () => void;
}

export function DiscoverTab({
  discoverView,
  setDiscoverView,
  curDiscoverId,
  discoverQi,
  setDiscoverQi,
  discoverResp,
  discoverResultData,
  startDiscoverTest,
  finishDiscoverTest,
  answerDiscoverLikert,
  answerDiscoverPair,
  answerDiscoverPicture,
  cardRef,
  reportRef,
  discoverLoading,
  onSwitchToAssessments,
  resultsData,
  onComingSoonClick,
  isCheckinMode = false,
  onBackToOverview,
}: DiscoverTabProps) {
  // "results" never renders here - the dashboard shows saved results on the
  // Assessments tab, so goTo("results") switches tabs instead. See T-510.
  const goTo = (v: string) => {
    if (v === "results") {
      onSwitchToAssessments();
    } else {
      setDiscoverView(v as "hub" | "test" | "result" | "results");
    }
  };

  // Back from a quiz result returns to the quiz list. The check-in's result
  // has no list behind it, so there back goes Home like any other tab.
  useInnerBack(() => {
    setDiscoverView("hub");
    return true;
  }, discoverView === "result" && !isCheckinMode);

  // Completed tests come from the server's history, matched on title the same
  // way useDashboard reopens a result from it.
  const doneIds = completedTestIds(resultsData?.timeline);
  // Latest result per test, from the same history (the timeline is newest-last
  // or newest-first depending on the caller, so compare dates rather than assume).
  const lastResults: Record<string, string> = {};
  const lastDates: Record<string, number> = {};
  for (const r of (resultsData?.timeline ?? []) as Array<{ quizTitle?: string; classification?: string; date?: string }>) {
    const id = Object.keys(TESTS).find((k) => TESTS[k].title === r.quizTitle);
    if (!id || !r.classification) continue;
    const at = r.date ? new Date(r.date).getTime() : 0;
    if (at >= (lastDates[id] ?? -1)) {
      lastDates[id] = at;
      lastResults[id] = r.classification;
    }
  }

  if (discoverLoading) {
    const curTitle = curDiscoverId && TESTS[curDiscoverId] ? TESTS[curDiscoverId].title : "your assessment";
    return (
      <div className="py-8 animate-fade-in flex justify-center">
        <InteractiveQuizLoader quizTitle={curTitle} />
      </div>
    );
  }

  // While a test is open, phones get the focused full-screen flow (DashboardLayout
  // hides its chrome and TestView supplies its own bar), so the page title goes.
  const inTest = discoverView === "test";

  return (
    <div
      className={cn(
        "animate-fade-in",
        isCheckinMode ? "space-y-4 pb-8" : "space-y-4 pb-8",
        inTest && "max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col max-md:space-y-0 max-md:pb-0",
      )}
    >
      <header className={cn("border-b border-ink-200/70 pb-3", (inTest || discoverView === "result") && "max-md:hidden")}>
        <h2 className="font-display text-xl font-semibold leading-tight text-ink-900 sm:text-2xl">
          {isCheckinMode ? TAB_LABELS.checkin : TAB_LABELS.discover}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-500">
          {isCheckinMode
            ? `${capitalize(countWord(TESTS.checkin.items?.length ?? 0))} short questions about how the last two weeks have felt.`
            : HUB_TAGLINE}
        </p>
      </header>

      <div className={cn("max-w-4xl mx-auto", inTest && "max-md:flex max-md:min-h-0 max-md:w-full max-md:flex-1 max-md:flex-col")}>
        {discoverView === "hub" && (
          <HubView startTest={startDiscoverTest} goTo={goTo} as="h2" doneIds={doneIds} lastResults={lastResults} />
        )}

        {discoverView === "test" && curDiscoverId && TESTS[curDiscoverId] && (() => {
          const cur = TESTS[curDiscoverId];
          const total = cur.kind === "pairs"
            ? cur.pairs!.length
            : cur.kind === "picture"
            ? 1
            : cur.items!.length;
          const progress = total > 1 ? (discoverQi / (total - 1)) * 100 : 100;
          return (
            <TestView
              focusChrome
              cur={cur}
              qi={discoverQi}
              resp={discoverResp}
              total={total}
              progress={progress}
              backLeavesTab={isCheckinMode}
              onBackClick={() => isCheckinMode && onBackToOverview ? onBackToOverview() : setDiscoverView("hub")}
              onPrevQuestion={() => {
                if (discoverQi > 0) setDiscoverQi(discoverQi - 1);
              }}
              onNextQuestion={() => {
                if (discoverQi < total - 1) {
                  setDiscoverQi(discoverQi + 1);
                } else {
                  if (isComplete(total, discoverResp)) finishDiscoverTest(curDiscoverId, cur, discoverResp);
                }
              }}
              onPickPicture={answerDiscoverPicture}
              onPickPair={answerDiscoverPair}
              onPickLikert={answerDiscoverLikert}
            />
          );
        })()}

        {discoverView === "result" && discoverResultData && curDiscoverId && TESTS[curDiscoverId] && (
          <div className="max-w-xl mx-auto animate-fade-in">
            <ResultView
              cur={TESTS[curDiscoverId]}
              curId={curDiscoverId}
              data={discoverResultData}
              accent={TESTS[curDiscoverId].accent}
              accentTo={TESTS[curDiscoverId].accentTo}
              cardRef={cardRef}
              reportRef={reportRef}
              onRetake={() => startDiscoverTest(curDiscoverId)}
              goTo={goTo}
              resultsData={resultsData}
              onComingSoonClick={onComingSoonClick}
            />
          </div>
        )}
      </div>
    </div>
  );
}
