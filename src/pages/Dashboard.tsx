import { lazy, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { STUDY_DETAILS_ROUTE, takeStudyPromptPending, wasStudyPromptShown } from "../lib/studyDetails";
import { loadTabs, prefetchTabs } from "../lib/prefetch";
import { useDashboard } from "../hooks/useDashboard";
import { useTalkActivity } from "../hooks/useTalkActivity";
import { storedTimeZone } from "../lib/timezone";
import { DashboardLayout } from "../components/dashboard/DashboardLayout";
import { OverviewTab } from "../components/dashboard/OverviewTab";
import { ProfileTab } from "../components/dashboard/ProfileTab";
import { TAB_LABELS } from "../components/dashboard/navLabels";
import { recallRoomName, rememberPendingNote, rememberRoom } from "../components/talk/roomMemory";



import { DailyCheckinPopup } from "../components/dashboard/DailyCheckinPopup";





import { config } from "../config";
import { usePageMeta, PAGE_META } from "../lib/pageMeta";
import { LazyBoundary, MountOnFirstUse } from "../components/LazyBoundary";

// The overview is what everyone lands on, so it stays in this chunk. Every other
// tab and the report/check-in modals load the first time they are used.
const AssessmentsTab = lazy(() => loadTabs.assessments().then((m) => ({ default: m.AssessmentsTab })));
const DiscoverTab = lazy(() => loadTabs.discover().then((m) => ({ default: m.DiscoverTab })));
const WriteMindlyTab = lazy(() => loadTabs.writemindly().then((m) => ({ default: m.WriteMindlyTab })));
const TalkMindlyTab = lazy(() => loadTabs.talkmindly().then((m) => ({ default: m.TalkMindlyTab })));
const CounselorBookingView = lazy(() => loadTabs.booking().then((m) => ({ default: m.CounselorBookingView })));
const ReportDetailModal = lazy(() => import("../components/dashboard/ReportDetailModal").then((m) => ({ default: m.ReportDetailModal })));
const ComingSoonModal = lazy(() => import("../components/dashboard/ComingSoonModal").then((m) => ({ default: m.ComingSoonModal })));

export function Dashboard() {
  const db = useDashboard();
  const talkActivity = useTalkActivity(db.user?.id);
  const [comingSoonFeature, setComingSoonFeature] = useState<"writemindly" | null>(null);

  // The tab name is the page title ("Quizzes - WellMindly"), the same word the nav uses.
  usePageMeta({ title: TAB_LABELS[db.activeTab] ?? PAGE_META.dashboard.title });
  useEffect(prefetchTabs, []);

  // Right after an email sign-up: the optional study-details screen, once,
  // then back here with the same tab and query.
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    if (takeStudyPromptPending() && !wasStudyPromptShown()) {
      const here = `${location.pathname}${location.search}`;
      navigate(`${STUDY_DETAILS_ROUTE}?next=${encodeURIComponent(here)}`, { replace: true });
    }
    // Only on the first open after sign-up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openFeature = (feature: "writemindly" | "talkmindly" | "sessionbooking") => {
    // WriteMindly is the only flagged surface; DashboardLayout:77 gates it the same way.
    if (feature === "writemindly" && !config.enableWriteMindly) {
      setComingSoonFeature(feature);
      return;
    }
    db.setActiveTab(feature);
  };

  return (
    <>
      <DashboardLayout
        activeTab={db.activeTab}
        setActiveTab={db.setActiveTab}
        mobileMenuOpen={db.mobileMenuOpen}
        setMobileMenuOpen={db.setMobileMenuOpen}
        firstName={db.firstName}
        lastName={db.lastName}
        email={db.email}
        initials={db.initials}
        logout={db.logout}
        onLogoClick={() => db.navigate("/")}
        onComingSoonClick={openFeature}
        talkHasNew={talkActivity.hasNew}
        testMode={(db.activeTab === "discover" || db.activeTab === "checkin") && db.discoverView === "test"}
      >
        {/* ---------- DASHBOARD HOME VIEW ---------- */}
        {db.activeTab === "overview" && (
          <OverviewTab
            greeting={db.greeting}
            firstName={db.firstName}
            dailyMood={db.dailyMood}
            historicalCheckins={db.historicalCheckins}
            resultsData={db.resultsData}
            onDailyCheckin={db.handleDailyCheckin}
            onRequestCheckin={() => db.setShowCheckinPopup(true)}
            onViewAssessments={() => db.setActiveTab("assessments")}
            onStartScreening={() => db.setActiveTab("checkin")}
            onBookSession={() => openFeature("sessionbooking")}
            onOpenSessions={() => openFeature("sessionbooking")}
            moodStatus={db.moodStatus}
            checkinsStatus={db.checkinsStatus}
            resultsStatus={db.resultsStatus}
            onRetry={db.retryHome}
            timeZone={storedTimeZone(db.user)}
            shelf={{
              talkActivity: talkActivity.items,
              lastRoomName: recallRoomName(),
              onOpenWrite: config.enableWriteMindly ? () => openFeature("writemindly") : undefined,
              onOpenTalk: (item) => {
                // Talk reopens the remembered room and, with a pending note, that note.
                if (item) {
                  rememberRoom(item.roomId, item.roomName);
                  rememberPendingNote(item.noteId);
                }
                openFeature("talkmindly");
              },
              onStartQuiz: db.openDiscoverTest,
            }}
          />
        )}

        {/* ---------- QUIZ RESULTS VIEW ---------- */}
        {db.activeTab === "assessments" && (
          <LazyBoundary><AssessmentsTab
            resultsData={db.resultsData}
            setSelectedReport={db.setSelectedReport}
            resultsStatus={db.resultsStatus}
            onRetry={db.retryResults}
            historyPage={db.historyPage}
            setHistoryPage={db.setHistoryPage}
            onExploreDiscover={() => db.setActiveTab("discover")}
            onStartScreening={() => db.setActiveTab("phq9")}
          /></LazyBoundary>
        )}

        {/* ---------- DISCOVER / CHECKIN VIEWS ---------- */}
        {(db.activeTab === "discover" || db.activeTab === "checkin") && (
          <LazyBoundary><DiscoverTab
            discoverView={db.discoverView}
            setDiscoverView={db.setDiscoverView}
            curDiscoverId={db.curDiscoverId}
            discoverQi={db.discoverQi}
            setDiscoverQi={db.setDiscoverQi}
            discoverResp={db.discoverResp}
            discoverResultData={db.discoverResultData}
            startDiscoverTest={db.startDiscoverTest}
            finishDiscoverTest={db.finishDiscoverTest}
            answerDiscoverLikert={db.answerDiscoverLikert}
            answerDiscoverPair={db.answerDiscoverPair}
            answerDiscoverPicture={db.answerDiscoverPicture}
            cardRef={db.cardRef}
            reportRef={db.reportRef}
            discoverLoading={db.discoverLoading}
            onSwitchToAssessments={() => db.setActiveTab("assessments")}
            resultsData={db.resultsData}
            onComingSoonClick={openFeature}
            isCheckinMode={db.activeTab === "checkin"}
            onBackToOverview={() => db.setActiveTab("overview")}
          /></LazyBoundary>
        )}

        {/* ---------- WRITEMINDLY VIEW ---------- */}
        {db.activeTab === "writemindly" && (
          <LazyBoundary><WriteMindlyTab onBack={() => db.setActiveTab("overview")} /></LazyBoundary>
        )}

        {/* ---------- TALKMINDLY VIEW ---------- */}
        {db.activeTab === "talkmindly" && (
          <LazyBoundary><TalkMindlyTab activity={talkActivity} /></LazyBoundary>
        )}

        {/* ---------- PROFILE ---------- */}
        {db.activeTab === "profile" && (
          <ProfileTab
            firstName={db.firstName}
            lastName={db.lastName}
            email={db.email}
            initials={db.initials}
            onOpenResults={() => db.setActiveTab("assessments")}
            onSignOut={db.logout}
          />
        )}

        {/* ---------- COUNSELOR BOOKING VIEW ---------- */}
        {db.activeTab === "sessionbooking" && (
          <LazyBoundary><CounselorBookingView /></LazyBoundary>
        )}
      </DashboardLayout>

      {/* ── Modals ──────────────────────────────────────── */}

      <DailyCheckinPopup
        show={db.showCheckinPopup}
        onClose={() => db.setShowCheckinPopup(false)}
        onSelect={db.handleDailyCheckin}
      />

      <MountOnFirstUse when={db.selectedReport !== null}>
      <ReportDetailModal
        report={db.selectedReport}
        onClose={() => db.setSelectedReport(null)}
      />
      </MountOnFirstUse>

      <MountOnFirstUse when={comingSoonFeature !== null}>
      <ComingSoonModal
        show={comingSoonFeature !== null}
        onClose={() => setComingSoonFeature(null)}
        feature={comingSoonFeature}
      />
      </MountOnFirstUse>
    </>
  );
}
