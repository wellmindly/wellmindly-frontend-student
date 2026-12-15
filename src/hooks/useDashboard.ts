import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation, useNavigationType } from "react-router-dom";
import api from "../services/api";
import { bandForAnswers } from "../lib/wellbeing";
import { emotionalLabelFor } from "../lib/checkinCopy";
import { useToast } from "../components/ui";

import {
  TESTS,
  saveResult,
  scoreProfile,
  rankDims,
  pickArchetype,
  loadAll,
  saveAll,
} from "../components/discover/types";
import { scoreValues } from "../components/discover/rank";
import type { PictureOption, TestDef, SavedResult } from "../components/discover/types";
import { trackEvent } from "../lib/analytics";
import { quizEventParams } from "../lib/analyticsParams";
import { classifySyncError, isSyncDue, requeueGuestResult, type SyncOutcome } from "../lib/guestSync";
import type { LoadStatus } from "../lib/loadStatus";
import { checkinBody, checkinTimezoneParams } from "../lib/timezone";
import { isSessionHeld } from "../lib/sessionExpiry";
import { runInnerBack } from "../lib/innerBack";
import { closeTopOverlay, exitApp, registerBackHandler } from "../lib/native";

export interface DiscoverResultData {
  resultId?: string | null;
  kind: string;
  scores?: Record<string, number>;
  top?: string[];
  /** Values: groups of values that came out equal. */
  levels?: string[][];
  archetype?: { name: string; desc: string };
  pictureOption?: PictureOption;
  aiFeedback?: { headline: string; narrative: string; tip: string; insights?: string[]; bandSafe?: boolean } | null;
  /** Raw total for the two check-ins. */
  total?: number;
}

/**
 * Valid dashboard tab identifiers.
 * Keep in step with menuItems in src/components/dashboard/DashboardLayout.tsx.
 */
export const TABS = new Set([
  "overview",
  "checkin",
  "assessments",
  "discover",
  "writemindly",
  "talkmindly",
  "sessionbooking",
  "profile",
]);

/**
 * `?tab=` accepts a couple of shorthands that aren't tabs in their own right:
 * `phq9` means "the discover tab, with the wellbeing check-in already running".
 * Resolving them here is what keeps `activeTab` a value the dashboard can actually
 * render - a cold load of `/dashboard?tab=phq9` previously set activeTab to the
 * literal string "phq9", which matches no branch, and the page came up blank.
 * Unknown tab params fallback to "overview" to prevent rendering an empty panel.
 */
export function normalizeTab(tab: string | null | undefined): string {
  if (!tab) return "overview";
  if (tab === "phq9") return "discover";
  return TABS.has(tab) ? tab : "overview";
}

/**
 * History state on the one dashboard entry that is not Home. The dashboard
 * keeps the history as [Home][tab]: opening a tab from Home pushes, switching
 * between tabs replaces, and back from any tab lands on Home. The marker is how
 * an entry we created is told apart from a deep link or a plain <Link>.
 */
export const TAB_ENTRY_STATE = { wmTab: true } as const;

export function isTabEntry(state: unknown): boolean {
  return !!state && typeof state === "object" && (state as { wmTab?: unknown }).wmTab === true;
}

export function useDashboard() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  // ── UI state ──────────────────────────────────────────────
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, _setActiveTab] = useState<string>(() =>
    normalizeTab(new URLSearchParams(window.location.search).get("tab")),
  );

  /**
   * Applies a tab to local state *without* touching history. Shared by
   * setActiveTab and by the back/forward sync effect, so a URL change and a
   * click end up in exactly the same state.
   */
  // A quiz started from outside the Quizzes tab (Home's "For today"). Held
  // until the URL has caught up, because the URL-sync effect below re-applies
  // "discover" once navigate() lands, which would otherwise reset to the hub.
  const pendingTestRef = useRef<string | null>(null);

  const applyTab = useCallback((tab: string) => {
    if (tab === "checkin" || tab === "phq9") {
      _setActiveTab(tab === "checkin" ? "checkin" : "discover");
      setCurDiscoverId(tab);
      setDiscoverQi(0);
      setDiscoverResp([]);
      setDiscoverResultData(null);
      setDiscoverView("test");
    } else if (tab === "discover" && pendingTestRef.current) {
      _setActiveTab("discover");
      setCurDiscoverId(pendingTestRef.current);
      setDiscoverQi(0);
      setDiscoverResp([]);
      setDiscoverResultData(null);
      setDiscoverView("test");
    } else if (tab === "discover") {
      _setActiveTab("discover");
      setDiscoverView("hub");
      setCurDiscoverId(null);
      setDiscoverQi(0);
      setDiscoverResp([]);
      setDiscoverResultData(null);
    } else {
      _setActiveTab(tab);
    }
  }, []);

  const navigationType = useNavigationType();
  // Read inside callbacks so setActiveTab keeps a stable identity.
  const locationRef = useRef(location);
  useLayoutEffect(() => {
    locationRef.current = location;
  });
  // Set just before navigate(-1) for an in-app "go Home", so the pop that
  // follows is not taken for the student pressing back.
  const expectedPopRef = useRef(false);
  // A <Link> into a tab while another tab was open: step back over the old
  // tab entry first, then replace it with this URL. See the effect below.
  const pendingReplaceRef = useRef<string | null>(null);

  const setActiveTab = useCallback(
    (tab: string) => {
      const target = normalizeTab(tab);
      const loc = locationRef.current;
      const onTabEntry =
        isTabEntry(loc.state) && normalizeTab(new URLSearchParams(loc.search).get("tab")) !== "overview";
      if (target === "overview") {
        // Home sits right under the tab entry, so going Home is going back:
        // the next back press then leaves the dashboard instead of revisiting tabs.
        if (onTabEntry) {
          expectedPopRef.current = true;
          navigate(-1);
        } else {
          applyTab("overview");
        }
        return;
      }
      applyTab(tab);
      navigate(`/dashboard?tab=${target}`, { replace: onTabEntry, state: TAB_ENTRY_STATE });
    },
    [applyTab, navigate],
  );

  // Keep state in step with the URL whenever history moves under us -
  // back/forward, or the Android back button - and keep the history in the
  // [Home][tab] shape.
  const rawUrlTab = new URLSearchParams(location.search).get("tab");
  const urlTab = normalizeTab(rawUrlTab);
  const prevLocationRef = useRef<typeof location | null>(null);
  useEffect(() => {
    const prev = prevLocationRef.current;
    prevLocationRef.current = location;
    const moved = !prev || prev.key !== location.key;

    if (moved) {
      const here = location.pathname + location.search + location.hash;
      const onTab = urlTab !== "overview";

      // Second half of the <Link> case: we are back on the old tab entry.
      if (navigationType === "POP" && pendingReplaceRef.current) {
        const url = pendingReplaceRef.current;
        pendingReplaceRef.current = null;
        navigate(url, { replace: true, state: TAB_ENTRY_STATE });
        return;
      }

      // A tab entry the dashboard did not create: a deep link, a redirect after
      // sign-in, or a <Link> from inside a tab. Put Home underneath it, so back
      // still goes to Home and the URL (including ?tab= and its extras) is kept.
      if (onTab && !isTabEntry(location.state)) {
        if (!prev) {
          navigate("/dashboard", { replace: true });
          navigate(here, { state: TAB_ENTRY_STATE });
        } else if (navigationType === "PUSH" && isTabEntry(prev.state)) {
          pendingReplaceRef.current = here;
          navigate(-1);
        } else {
          navigate(here, { replace: true, state: TAB_ENTRY_STATE });
        }
        return;
      }

      // Back from a tab landed on Home. A step inside the tab (an open sheet, a
      // Talk room, a running quiz) is undone first, and the tab entry is put
      // back. While a crisis surface holds the session, nothing is intercepted.
      if (navigationType === "POP" && prev && isTabEntry(prev.state) && !onTab) {
        if (expectedPopRef.current) {
          expectedPopRef.current = false;
        } else if (!isSessionHeld() && (closeTopOverlay() || runInnerBack())) {
          navigate(prev.pathname + prev.search + prev.hash, { state: TAB_ENTRY_STATE });
          return;
        }
      }
    }

    // Only when history moved. setActiveTab updates the tab at once, but the
    // router commits the new URL a render later (a transition); reconciling on
    // that render would see the old URL and flick back to the previous tab for
    // a frame, which also made the scroll memory save a half-way position.
    if (!moved) return;
    if (urlTab !== activeTab) applyTab(rawUrlTab ?? "overview");
    else if (urlTab === "discover") pendingTestRef.current = null;
  }, [location, navigationType, navigate, urlTab, rawUrlTab, activeTab, applyTab]);

  // Android back on Home leaves the app rather than walking back into the
  // pages before the dashboard (sign-in, the landing page). Overlays and the
  // drawer are closed first by the global handler and DashboardLayout.
  useEffect(() => {
    if (activeTab !== "overview" || mobileMenuOpen) return;
    return registerBackHandler(() => {
      exitApp();
      return true;
    });
  }, [activeTab, mobileMenuOpen]);

  /** Opens a quiz straight from another tab, e.g. Home's "Next quiz" row. */
  const openDiscoverTest = useCallback(
    (id: string) => {
      pendingTestRef.current = id;
      setActiveTab("discover");
    },
    [setActiveTab],
  );

  const [greeting] = useState(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  });

  // ── Daily check-in ───────────────────────────────────────
  const [dailyMood, setDailyMood] = useState<number | null>(null);
  const [historicalCheckins, setHistoricalCheckins] = useState<any[]>([]);
  const [showCheckinPopup, setShowCheckinPopup] = useState(false);

  // ── Quiz results / trajectory ────────────────────────────
  const [resultsData, setResultsData] = useState<any>(null);
  // Fetch status is tracked apart from the data: a failed request used to leave
  // the data empty, and every surface then rendered its "nothing yet" state.
  const [moodStatus, setMoodStatus] = useState<LoadStatus>("loading");
  const [checkinsStatus, setCheckinsStatus] = useState<LoadStatus>("loading");
  const [resultsStatus, setResultsStatus] = useState<LoadStatus>("loading");
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [historyPage, setHistoryPage] = useState(1);

  // ── Discover tab ─────────────────────────────────────────
  const [discoverView, setDiscoverView] = useState<"hub" | "test" | "result" | "results">(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const showResult = params.get("showResult") || (tab === "checkin" ? "checkin" : null);
    if (showResult && TESTS[showResult]) {
      const all = loadAll();
      if (all[showResult]?.length) return "result";
    }
    if (tab === "checkin" || tab === "phq9") return "test";
    return "hub";
  });
  const [curDiscoverId, setCurDiscoverId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab");
    const showResult = params.get("showResult");
    if (showResult && TESTS[showResult]) return showResult;
    if (tab === "checkin" || tab === "phq9") return tab;
    return null;
  });
  const [discoverQi, setDiscoverQi] = useState(0);
  const [discoverResp, setDiscoverResp] = useState<(number | string)[]>([]);
  const [discoverResultData, setDiscoverResultData] = useState<DiscoverResultData | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const showResult = params.get("showResult") || (params.get("tab") === "checkin" ? "checkin" : null);
    if (showResult && TESTS[showResult]) {
      const all = loadAll();
      const guestList = all[showResult];
      const latest = guestList && guestList.length > 0 ? guestList[guestList.length - 1] : null;
      if (latest) {
        return {
          resultId: null,
          kind: showResult === "phq9"
            ? "phq9"
            : showResult === "checkin"
              ? "checkin"
              : showResult === "mood"
                ? "picture"
                : showResult === "strengths"
                  ? "strengths"
                  : showResult === "bigfive"
                    ? "bigfive"
                    : showResult === "values"
                      ? "values"
                      : "type",
          scores: latest.scores,
          top: latest.top,
          levels: latest.levels,
          archetype: showResult === "bigfive" && latest.scores ? pickArchetype(latest.scores) : undefined,
          pictureOption: showResult === "mood" && (latest.label || latest.summary)
            ? TESTS.mood.options?.find((o: any) => o.label === (latest.label || latest.summary))
            : undefined,
          aiFeedback: latest.aiFeedback || null,
        };
      }
    }
    return null;
  });

  const cardRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const submittingRef = useRef(false);
  // The body of the last /quizzes/submit that failed, so Retry can send exactly
  // what the student answered instead of making them redo the quiz.
  const failedSubmitRef = useRef<Record<string, unknown> | null>(null);

  // ── API helpers ──────────────────────────────────────────
  // `showLoading` is for a student-triggered retry. Background refreshes (after a
  // quiz submit) keep what is on screen, and if they fail the old data stays.
  const fetchResults = async (showLoading = false) => {
    if (showLoading) setResultsStatus("loading");
    try {
      const response = await api.get("/students/me/results");
      setResultsData(response.data);
      setResultsStatus("ready");
    } catch (err) {
      console.error("Failed to fetch quiz results:", err);
      setResultsStatus((s) => (s === "ready" ? "ready" : "error"));
    }
  };

  const fetchCheckins = async (showLoading = false) => {
    if (showLoading) setCheckinsStatus("loading");
    try {
      const response = await api.get("/students/me/daily-checkins");
      if (response.data && response.data.checkins) {
        setHistoricalCheckins(response.data.checkins);
      }
      setCheckinsStatus("ready");
    } catch (err) {
      console.error("Failed to fetch historical daily check-ins:", err);
      setCheckinsStatus((s) => (s === "ready" ? "ready" : "error"));
    }
  };

  const fetchDailyMood = async (showLoading = false) => {
    if (showLoading) setMoodStatus("loading");
    try {
      const response = await api.get("/students/me/daily-checkin", {
        params: checkinTimezoneParams(),
      });
      if (response.data && response.data.checkin !== null) {
        setDailyMood(response.data.checkin);
        setShowCheckinPopup(false);
      }
      // No auto-opening sheet when there is no check-in yet: Home's first card
      // is the same five faces inline, and a modal over it asked twice.
      setMoodStatus("ready");
    } catch (err) {
      console.error("Failed to fetch daily check-in:", err);
      setMoodStatus((s) => (s === "ready" ? "ready" : "error"));
    }
  };

  /** Retry for every Home request; only the ones that failed need to run again. */
  const retryHome = () => {
    if (moodStatus === "error") fetchDailyMood(true);
    if (checkinsStatus === "error") fetchCheckins(true);
    if (resultsStatus === "error") fetchResults(true);
  };

  const submitDiscoverToBackend = async (
    quizId: string,
    title: string,
    category: string,
    overallScore: number,
    maxScore: number,
    classification: string,
    answers?: any
  ) => {
    setDiscoverLoading(true);
    const body = {
      // (quiz_completed is sent below, after the save succeeds)
      quizTitle: title,
      quizCategory: category,
      overallScore,
      maxScore,
      classification,
      answers,
    };
    try {
      const response = await api.post("/quizzes/submit", body);
      failedSubmitRef.current = null;
      trackEvent("quiz_completed", quizEventParams(quizId, category));
      fetchResults();
      return {
        saved: true,
        resultId: response.data?.id || null,
        aiFeedback: response.data?.aiFeedback || null,
      };
    } catch (err) {
      console.error("Failed to submit Discover result to backend:", err);
      failedSubmitRef.current = body;
      return { saved: false, resultId: null, aiFeedback: null };
    } finally {
      setDiscoverLoading(false);
    }
  };

  const syncGuestResultToBackend = useCallback(async (_id: string, test: TestDef, res: SavedResult): Promise<SyncOutcome> => {
    const category = test.tag?.split(" · ")[0] || "General";
    let overallScore = 100;
    let maxScore = 100;

    if (test.kind === "profile" && !test.archetype && res.scores) {
      let minPoints = 1;
      let maxPoints = 5;
      if (test.scale && test.scale.length > 0) {
        const vals = test.scale.map((x: any) => x[1]);
        minPoints = Math.min(...vals);
        maxPoints = Math.max(...vals);
      }
      const range = maxPoints - minPoints || 1;
      overallScore = Object.values(res.scores).reduce<number>((sum, p) => {
        const rating = Math.round((Number(p) / 100) * range) + minPoints;
        return sum + rating;
      }, 0);
      maxScore = test.items ? test.items.length * maxPoints : 30;
    } else if (res.tone !== undefined) {
      overallScore = res.tone;
      maxScore = 100;
    }

    const classification = res.summary || res.label || "Completed";
    const answers: any = {};
    if (res.scores) answers.scores = res.scores;
    if (res.top) answers.top = res.top;
    if (res.tone !== undefined) answers.tone = res.tone;
    if (res.label) answers.label = res.label;
    answers.summary = classification;

    try {
      const response = await api.post("/quizzes/submit", {
        quizTitle: test.title,
        quizCategory: category,
        overallScore,
        maxScore,
        classification,
        answers,
      });

      if (response.data?.aiFeedback) {
        setDiscoverResultData((prev) =>
          prev
            ? {
                ...prev,
                resultId: response.data.id || prev.resultId,
                aiFeedback: response.data.aiFeedback,
              }
            : null
        );
      }
      fetchResults();
      return "ok";
    } catch (err) {
      // "drop": the server rejected the result itself (400 and similar), so
      // sending it again can never work. "retry": offline or a server error.
      console.error("Failed to sync guest result with backend:", err);
      return classifySyncError(err);
    }
  }, []);

  // ── Bootstrap ────────────────────────────────────────────
  useEffect(() => {
    fetchDailyMood();
    fetchCheckins();
    fetchResults();
  }, []);

  // Redirect to a specific quiz result page if showResult is set in the URL (e.g. after login/signup)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const showResult = params.get("showResult") || (params.get("tab") === "checkin" ? "checkin" : null);
    if (!showResult) return;

    const testDef = TESTS[showResult];
    if (!testDef) return;

    const allDiscover = loadAll();
    const guestList = allDiscover[showResult];
    const latestGuest = guestList && guestList.length > 0 ? guestList[guestList.length - 1] : null;

    if (latestGuest) {
      const data: DiscoverResultData = {
        resultId: null,
        kind: showResult === "phq9"
          ? "phq9"
          : showResult === "checkin"
            ? "checkin"
            : showResult === "mood"
              ? "picture"
              : showResult === "strengths"
                ? "strengths"
                : showResult === "bigfive"
                  ? "bigfive"
                  : showResult === "values"
                    ? "values"
                    : "type",
        scores: latestGuest.scores,
        top: latestGuest.top,
        levels: latestGuest.levels,
        archetype: showResult === "bigfive" && latestGuest.scores
          ? pickArchetype(latestGuest.scores)
          : undefined,
        pictureOption: showResult === "mood" && (latestGuest.label || latestGuest.summary)
          ? TESTS.mood.options?.find((o: any) => o.label === (latestGuest.label || latestGuest.summary))
          : undefined,
        aiFeedback: latestGuest.aiFeedback || null,
      };

      setCurDiscoverId(showResult);
      setDiscoverResultData(data);
      setDiscoverView("result");
      _setActiveTab(showResult === "checkin" ? "checkin" : "discover");

      navigate(showResult === "checkin" ? "/dashboard?tab=checkin" : "/dashboard?tab=discover", { replace: true, state: TAB_ENTRY_STATE });

      delete allDiscover[showResult];
      saveAll(allDiscover);

      void syncGuestResultToBackend(showResult, testDef, latestGuest).then((outcome) => {
        if (outcome === "retry") requeueGuestResult(showResult, latestGuest);
      });
      return;
    }

    if (resultsData?.timeline) {
      const testDef = TESTS[showResult];
      if (testDef) {
        // Find latest matching result in timeline
        const matches = resultsData.timeline.filter((r: any) => r.quizTitle === testDef.title);
        if (matches.length > 0) {
          const latest = matches[matches.length - 1];

          // Reconstruct discoverResultData
          const data: DiscoverResultData = {
            resultId: latest.id,
            kind: showResult === "phq9"
              ? "phq9"
              : showResult === "checkin"
                ? "checkin"
                : showResult === "mood"
                  ? "picture"
                  : showResult === "strengths"
                    ? "strengths"
                    : showResult === "bigfive"
                      ? "bigfive"
                      : showResult === "values"
                        ? "values"
                        : "type",
            scores: latest.answers?.scores || latest.scores,
            total: typeof latest.score === "number" ? latest.score : undefined,
            top: latest.answers?.top || latest.top,
            levels: latest.answers?.levels || latest.levels,
            archetype: showResult === "bigfive" && (latest.answers?.scores || latest.scores)
              ? pickArchetype(latest.answers?.scores || latest.scores)
              : undefined,
            pictureOption: showResult === "mood" && (latest.answers?.label || latest.label || latest.classification)
              ? TESTS.mood.options?.find((o: any) => o.label === (latest.answers?.label || latest.label || latest.classification))
              : undefined,
            aiFeedback: latest.aiFeedback,
          };

          setCurDiscoverId(showResult);
          setDiscoverResultData(data);
          setDiscoverView("result");
          _setActiveTab(showResult === "checkin" ? "checkin" : "discover");

          // Clean the query parameters
          navigate(showResult === "checkin" ? "/dashboard?tab=checkin" : "/dashboard?tab=discover", { replace: true, state: TAB_ENTRY_STATE });
        }
      }
    }
  }, [resultsData, navigate, syncGuestResultToBackend]);

  // Sync any remaining guest results from other tests in the background
  useEffect(() => {
    const allDiscover = loadAll();
    const entries = Object.entries(allDiscover);
    if (entries.length === 0) return;

    const params = new URLSearchParams(window.location.search);
    const showResult = params.get("showResult");

    // Claim the entries *before* the first await. The old loop removed them
    // only after posting, so a second run of this effect (React StrictMode,
    // or the dashboard remounting) read the same list and posted every result
    // again - one finished quiz became two or three rows in the history.
    // Results still inside their back-off window (lib/guestSync) are not
    // claimed: they stay in the store untouched until they are due.
    const now = Date.now();
    const claimed: Array<[string, SavedResult[]]> = [];
    for (const [quizId, list] of entries) {
      if (quizId === showResult || !TESTS[quizId]) continue;
      const due = list.filter((r) => isSyncDue(r, now));
      if (due.length === 0) continue;
      claimed.push([quizId, due]);
      const waiting = list.filter((r) => !isSyncDue(r, now));
      if (waiting.length > 0) allDiscover[quizId] = waiting;
      else delete allDiscover[quizId];
    }
    if (claimed.length === 0) return;
    saveAll(allDiscover);

    (async () => {
      for (const [quizId, list] of claimed) {
        const test = TESTS[quizId];
        for (const r of list) {
          const outcome = await syncGuestResultToBackend(quizId, test, r);
          // Offline or a server error: put it back for a later visit (with a
          // growing delay and a limit on tries) rather than dropping a result
          // the student never saw saved. A 400 will never succeed: drop it.
          if (outcome === "retry") requeueGuestResult(quizId, r);
        }
      }
    })();
  }, [syncGuestResultToBackend]);

  // ── Discover flow ────────────────────────────────────────
  const startDiscoverTest = (id: string) => {
    setCurDiscoverId(id);
    setDiscoverQi(0);
    setDiscoverResp([]);
    setDiscoverResultData(null);
    setDiscoverView("test");
  };

  /**
   * The browser copy (discover/types.ts saveResult) is the *guest* store: the
   * dashboard posts everything in it to the server on its next load. Writing a
   * signed-in student's result there after it had already been saved is what
   * doubled their history, so it is only kept when the save failed - then the
   * next visit retries it, and the student is told.
   */
  const keepLocallyIfUnsaved = (saved: boolean, id: string, res: SavedResult) => {
    if (saved) return;
    saveResult(id, res);
    const body = failedSubmitRef.current;
    // One save at a time, and none after it has worked. The toast's Retry button
    // stays clickable while it animates out, so a quick double click used to send
    // the same submission twice.
    let inFlight = false;
    let done = false;
    const offerRetry = () => {
      toast("We couldn't save this result to your account. Your answers are kept.", {
        tone: "error",
        action: body ? { label: "Retry", onClick: () => retrySave(id, res, body) } : undefined,
      });
    };
    offerRetry();

    async function retrySave(quizId: string, saved: SavedResult, payload: Record<string, unknown>) {
      if (inFlight || done) return;
      inFlight = true;
      try {
        const response = await api.post("/quizzes/submit", payload);
        // Saved: drop the browser copy so the next visit does not post it twice.
        const all = loadAll();
        if (all[quizId]) {
          all[quizId] = all[quizId].filter((r) => r.t !== saved.t);
          if (all[quizId].length === 0) delete all[quizId];
          saveAll(all);
        }
        setDiscoverResultData((prev) =>
          prev
            ? {
                ...prev,
                resultId: response.data?.id || prev.resultId,
                aiFeedback: response.data?.aiFeedback || prev.aiFeedback,
              }
            : prev,
        );
        trackEvent("quiz_completed", quizEventParams(quizId, String(payload.quizCategory ?? "")));
        fetchResults();
        done = true;
        toast("Saved to your account.", { tone: "success" });
      } catch (err) {
        console.error("Retry of Discover result save failed:", err);
        offerRetry();
      } finally {
        inFlight = false;
      }
    }
  };

  const finishDiscoverTest = async (id: string, test: TestDef, responses: (number | string)[]) => {
    // One submission per attempt. A double tap on the last answer (Likert
    // advances on a 200ms timer) used to post the same result twice.
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      await scoreAndSubmit(id, test, responses);
    } finally {
      submittingRef.current = false;
    }
  };

  const scoreAndSubmit = async (id: string, test: TestDef, responses: (number | string)[]) => {
    const category = test.tag?.split(" · ")[0] || "General";

    if (test.kind === "pairs") {
      // Head-to-head tie-break and "these sit level" groups: see discover/rank.ts.
      const { scores, order, levels } = scoreValues(responses as string[], test.pairs!.map((p) => p.map((o) => ({ v: o.v }))));
      const top = order.slice(0, 2);
      const summary = top.join(" + ");

      const { saved, resultId, aiFeedback } = await submitDiscoverToBackend(id, test.title, category, 100, 100, summary, { top, summary, responses, scores, levels });

      keepLocallyIfUnsaved(saved, id, { t: Date.now(), summary, top, scores, levels, aiFeedback });
      setDiscoverResultData({ resultId, kind: "values", top, scores, levels, aiFeedback });
      setDiscoverView("result");
      return;
    }

    const scores = scoreProfile(test.items!, responses as number[], test.scale);
    const ranked = rankDims(scores);

    if (test.kind === "rank") {
      const top = ranked.slice(0, test.topN).map((x) => x[0]);
      const summary = top.join(", ");

      const { saved, resultId, aiFeedback } = await submitDiscoverToBackend(id, test.title, category, 100, 100, summary, { scores, top, summary, responses });

      keepLocallyIfUnsaved(saved, id, { t: Date.now(), summary, scores, top, aiFeedback });
      setDiscoverResultData({ resultId, kind: "strengths", scores, top, aiFeedback });
      setDiscoverView("result");
      return;
    }

    if (test.kind === "type") {
      const top = ranked[0][0];

      const { saved, resultId, aiFeedback } = await submitDiscoverToBackend(id, test.title, category, 100, 100, top, { scores, top: [top], summary: top, responses });

      keepLocallyIfUnsaved(saved, id, { t: Date.now(), summary: top, scores, top: [top], aiFeedback });
      setDiscoverResultData({ resultId, kind: "type", scores, top: [top], aiFeedback });
      setDiscoverView("result");
      return;
    }

    // profile
    const summary = ranked[0][0] + " strongest";
    if (test.archetype) {
      const arch = pickArchetype(scores);

      const { saved, resultId, aiFeedback } = await submitDiscoverToBackend(id, test.title, category, 100, 100, arch.name, { scores, archetype: arch, responses });

      keepLocallyIfUnsaved(saved, id, { t: Date.now(), summary, scores, aiFeedback });
      setDiscoverResultData({ resultId, kind: "bigfive", scores, archetype: arch, aiFeedback });
      setDiscoverView("result");
    } else {
      const sum = (responses as number[]).reduce((a, b) => a + b, 0);
      const maxPoints = test.scale ? Math.max(...test.scale.map((x: any) => x[1])) : 5;
      const maxScore = test.items!.length * maxPoints;

      // Both check-ins store their band, never "Strongest: X": the top
      // dimension is only the least-low one when every answer is low, and
      // that string used to steer the AI into upbeat copy (lib/checkinCopy.ts).
      let classText = "Strongest: " + ranked[0][0];
      if (id === "checkin") {
        classText = emotionalLabelFor(sum);
      }
      if (id === "phq9") {
        // One band table, shared with ReportDetailModal and mirrored in
        // backend/src/routes/quizzes.ts. This used to read
        // "Escalated Anxiety / Stress" at 13+ while the server wrote
        // "Severe Depression" for the same score - a diagnosis neither side
        // was in a position to make. See lib/wellbeing.ts.
        classText = bandForAnswers(sum, scores).label;
      }

      const { saved, resultId, aiFeedback } = await submitDiscoverToBackend(
        id,
        test.title,
        category,
        sum,
        maxScore,
        classText,
        { scores, summary: classText, responses }
      );

      keepLocallyIfUnsaved(saved, id, { t: Date.now(), summary: classText, scores, aiFeedback });
      setDiscoverResultData({ resultId, kind: id === "phq9" ? "phq9" : "checkin", scores, aiFeedback, total: sum });
      setDiscoverView("result");
    }
  };

  // Answering only records the choice. TestView moves to the next question after
  // a short pause; the last answer opens the result the same way (TestView).
  const answerDiscoverLikert = (val: number) => {
    const cur = curDiscoverId ? TESTS[curDiscoverId] : null;
    if (!cur || !cur.items) return;
    const newResp = [...discoverResp];
    newResp[discoverQi] = val;
    setDiscoverResp(newResp);
  };

  const answerDiscoverPair = (val: string) => {
    const cur = curDiscoverId ? TESTS[curDiscoverId] : null;
    if (!cur || !cur.pairs) return;
    const newResp = [...discoverResp];
    newResp[discoverQi] = val;
    setDiscoverResp(newResp);
  };

  const answerDiscoverPicture = async (opt: PictureOption) => {
    if (!curDiscoverId || submittingRef.current) return;
    submittingRef.current = true;
    try {
      await submitPicture(curDiscoverId, opt);
    } finally {
      submittingRef.current = false;
    }
  };

  const submitPicture = async (curDiscoverId: string, opt: PictureOption) => {
    const test = TESTS[curDiscoverId];
    const category = test.tag?.split(" · ")[0] || "General";

    const { saved, resultId, aiFeedback } = await submitDiscoverToBackend(curDiscoverId, test.title, category, opt.tone, 100, opt.label);

    keepLocallyIfUnsaved(saved, curDiscoverId, { t: Date.now(), summary: opt.label, tone: opt.tone, label: opt.label, aiFeedback });
    setDiscoverResultData({ resultId, kind: "picture", pictureOption: opt, aiFeedback });
    setDiscoverView("result");
  };



  // ── Daily check-in handler ───────────────────────────────
  const handleDailyCheckin = async (rating: number) => {
    const previousMood = dailyMood;
    try {
      setDailyMood(rating);
      await api.post("/students/me/daily-checkin", checkinBody(rating));
      // After the save only, and a bare count: the consent banner promises
      // analytics never include moods, so no rating or bucket goes with it.
      trackEvent("check_in_completed");
      fetchCheckins();

      // Feedback happens in place: the face moves into the Today card, the
      // reflection line appears and today's dot fills in the week strip. A
      // success toast on top of that covered the strip, so there is none.
    } catch (err) {
      console.error("Failed to save daily check-in:", err);
      // The mood was shown optimistically. Leaving it there after the save
      // failed told the student "checked in" for a day the server never saw.
      setDailyMood(previousMood);
      toast("We couldn't save your mood. Check your connection and try again.", {
        tone: "error",
      });
    }
  };

  // ── Derived user values ──────────────────────────────────
  const firstName = user?.firstName || "Student";
  const lastName = user?.lastName || "";
  const email = user?.email || "";
  const initials = `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase() || "S";

  return {
    // auth / nav
    user,
    logout,
    navigate,
    firstName,
    lastName,
    email,
    initials,
    greeting,

    // layout
    mobileMenuOpen,
    setMobileMenuOpen,
    activeTab,
    setActiveTab,

    // daily check-in
    dailyMood,
    handleDailyCheckin,
    showCheckinPopup,
    setShowCheckinPopup,
    historicalCheckins,
    fetchCheckins,
    moodStatus,
    checkinsStatus,
    resultsStatus,
    retryHome,
    retryResults: () => fetchResults(true),

    // quiz results
    resultsData,
    selectedReport,
    setSelectedReport,
    historyPage,
    setHistoryPage,

    // discover
    discoverView,
    setDiscoverView,
    curDiscoverId,
    discoverQi,
    setDiscoverQi,
    discoverResp,
    discoverResultData,
    startDiscoverTest,
    openDiscoverTest,
    finishDiscoverTest,
    answerDiscoverLikert,
    answerDiscoverPair,
    answerDiscoverPicture,
    cardRef,
    reportRef,
    discoverLoading,

  };
}
