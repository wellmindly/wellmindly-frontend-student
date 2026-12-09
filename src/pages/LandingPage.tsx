import { lazy, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LandingHeader } from "../components/landing/LandingHeader";
import { LandingFooter } from "../components/landing/LandingFooter";
import { HeroSection } from "../components/landing/HeroSection";

import { ExploreToolsSection } from "../components/landing/sections/ExploreToolsSection";
import { CoachingSection } from "../components/landing/sections/CoachingSection";
import { CampusSupportSection } from "../components/landing/sections/CampusSupportSection";


import type { CoachItem } from "../components/landing/sections/types";
import { config } from "../config";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import { scrollToElement } from "../lib/a11y";
import { trackEvent } from "../lib/analytics";
import { usePageMeta, PAGE_META } from "../lib/pageMeta";
import { useNearViewport } from "../hooks/useNearViewport";
import { prefetchDashboard } from "../lib/prefetch";
import { MountOnFirstUse } from "../components/LazyBoundary";

// Modals are opened on demand, so their code is fetched on demand too.
const ComingSoonModal = lazy(() =>
  import("../components/dashboard/ComingSoonModal").then((m) => ({ default: m.ComingSoonModal })),
);
const CoachBookingModal = lazy(() =>
  import("../components/landing/sections/CoachBookingModal").then((m) => ({ default: m.CoachBookingModal })),
);
const EligibilityModal = lazy(() =>
  import("../components/booking/EligibilityModal").then((m) => ({ default: m.EligibilityModal })),
);

export type { CoachItem } from "../components/landing/sections/types";


const BOOKING_SLOTS = ["Mon 4:00pm", "Tue 10:00am", "Wed 6:30pm", "Thu 5:00pm", "Sat 9:00am", "Sun 11:00am"];

export function LandingPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [comingSoonFeature, setComingSoonFeature] = useState<"writemindly" | null>(null);
  const [showEligibilityModal, setShowEligibilityModal] = useState(false);
  
  usePageMeta(PAGE_META.home);
  // A signed-in student on the landing page is most likely heading to the dashboard.
  useEffect(() => { if (isAuthenticated) prefetchDashboard(); }, [isAuthenticated]);
  
  const [coaches, setCoaches] = useState<CoachItem[]>([]);
  const [loadingCoaches, setLoadingCoaches] = useState(true);
  const [coachesError, setCoachesError] = useState(false);
  const [selectedCoach, setSelectedCoach] = useState<CoachItem | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  const fetchCoaches = () => {
    setLoadingCoaches(true);
    setCoachesError(false);
    api.get("/contacts/coaches")
      .then((res) => {
        if (res.data && Array.isArray(res.data.coaches) && res.data.coaches.length > 0) {
          setCoaches(res.data.coaches);
        } else {
          setCoaches([]);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch coaches:", err);
        setCoachesError(true);
      })
      .finally(() => {
        setLoadingCoaches(false);
      });
  };

  // The directory sits below the fold: fetch it when the section is about to
  // scroll into view (loading skeletons show until then), not during first paint.
  const coachesNear = useNearViewport("coaching-section");
  useEffect(() => {
    if (coachesNear) fetchCoaches();
  }, [coachesNear]);
 
  const handleCrisisClick = () => {
    // Sensitive crisis interactions must never be transmitted to third-party analytics
    navigate("/crisis");
  };

  const handleCheckInClick = () => {
    // Non-sensitive generic hero engagement; check-in mood/answers are never sent
    trackEvent("primary_cta_clicked", { cta_id: "landing_hero_cta" });
    // The check-in lives in the dashboard; signed-out visitors sign in first.
    if (isAuthenticated) {
      navigate("/dashboard?tab=checkin");
      return;
    }
    navigate(`/login?redirect=${encodeURIComponent("/dashboard?tab=checkin")}`);
  };

  const handleCoachingScroll = () => {
    trackEvent("primary_cta_clicked", { cta_id: "coaching_section_scroll" });
    scrollToElement(document.getElementById("coaching-section"));
  };

  const handleWriteMindlyClick = () => {
    trackEvent("feature_opened", { feature_id: "writemindly" });
    if (!config.enableWriteMindly) {
      setComingSoonFeature("writemindly");
      return;
    }
    if (isAuthenticated) {
      navigate("/dashboard?tab=writemindly");
    } else {
      navigate(`/login?redirect=${encodeURIComponent("/dashboard?tab=writemindly")}`);
    }
  };

  const handleTalkMindlyClick = () => {
    trackEvent("feature_opened", { feature_id: "talkmindly" });
    if (isAuthenticated) {
      navigate("/dashboard?tab=talkmindly");
    } else {
      navigate(`/login?redirect=${encodeURIComponent("/dashboard?tab=talkmindly")}`);
    }
  };
 
  /**
   * Where "See availability" actually goes: the real booking flow in the
   * dashboard, narrowed to that coach when the directory gave us their id.
   * `/contacts/coaches` and `/v1/students/counselors` both key on
   * `counselorProfile.id`, so the id travels between the two screens.
   */
  const bookingPathFor = (coach: CoachItem | null) =>
    coach?.id
      ? `/dashboard?tab=sessionbooking&counselor=${encodeURIComponent(coach.id)}`
      : "/dashboard?tab=sessionbooking";

  const handleSelectCoach = (coach: CoachItem) => {
    // Counseling session booking interactions are not transmitted to third-party analytics
    if (isAuthenticated) {
      const isUniStudent = !!user?.universityId || !!user?.universityVerified;
      if (!isUniStudent) {
        setShowEligibilityModal(true);
        return;
      }
      navigate(bookingPathFor(coach));
      return;
    }
    setSelectedCoach(coach);
    setSelectedSlot(null);
  };

  // Only reachable while signed out: signed-in students never open the preview.
  const confirmBooking = () => {
    if (!selectedCoach || selectedSlot === null) return;
    // Session booking preview interactions are not transmitted to third-party analytics
    navigate(`/login?redirect=${encodeURIComponent(bookingPathFor(selectedCoach))}`);
  };


  return (
    <div className="min-h-screen bg-paper text-ink font-sans selection:bg-rose/20 selection:text-ink relative overflow-x-hidden pb-12 flex flex-col justify-between">
      <div>
        {/* Header Layout */}
        <LandingHeader onCrisisClick={handleCrisisClick} />

        {/* Main Content Layout */}
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-4 sm:px-6 relative z-10">
          {/* Hero Section */}
          <HeroSection 
            onCheckInClick={handleCheckInClick} 
            onBookCoachClick={handleCoachingScroll}
            onBubbleClick={(bubbleId) => {
              if (bubbleId === "writemindly") {
                handleWriteMindlyClick();
                return;
              }
              if (bubbleId === "talkmindly") {
                handleTalkMindlyClick();
                return;
              }
              const row = document.getElementById(`care-${bubbleId}`);
              scrollToElement(row ?? document.getElementById("explore-tools"), {
                block: "center",
              });
            }}
          />

          {/* Care path: one question, three answers */}
          <ExploreToolsSection
            onWriteMindlyClick={handleWriteMindlyClick}
            onTalkMindlyClick={handleTalkMindlyClick}
            onCoachingClick={handleCoachingScroll}
          />

          {/* Redesigned Mobile-First "Book a Coach" Section */}
          <CoachingSection
            coaches={coaches}
            loading={loadingCoaches}
            error={coachesError}
            onRetry={fetchCoaches}
            onSelectCoach={handleSelectCoach}
          />

          {/* Institutional Trust Section */}
          <CampusSupportSection />
        </main>
      </div>

      {/* Footer Layout */}
      <LandingFooter onCrisisClick={handleCrisisClick} />

      {/* Coach Booking Modal */}
      <MountOnFirstUse when={selectedCoach !== null}>
      <CoachBookingModal
        selectedCoach={selectedCoach}
        selectedSlot={selectedSlot}
        bookingSlots={BOOKING_SLOTS}
        onSelectSlot={setSelectedSlot}
        onClose={() => setSelectedCoach(null)}
        onConfirm={confirmBooking}
        onOpenEligibility={() => setShowEligibilityModal(true)}
      />
      </MountOnFirstUse>

      {/* Non-University Student Eligibility Modal */}
      <MountOnFirstUse when={showEligibilityModal}>
      <EligibilityModal
        open={showEligibilityModal}
        onClose={() => setShowEligibilityModal(false)}
        onNavigateTab={(tab) => {
          if (isAuthenticated) {
            navigate(`/dashboard?tab=${tab}`);
          } else {
            navigate(`/login?redirect=${encodeURIComponent(`/dashboard?tab=${tab}`)}`);
          }
        }}
      />
      </MountOnFirstUse>

      {/* Coming Soon Feature Modal */}
      <MountOnFirstUse when={comingSoonFeature !== null}>
      <ComingSoonModal
        show={comingSoonFeature !== null}
        onClose={() => setComingSoonFeature(null)}
        feature={comingSoonFeature}
      />
      </MountOnFirstUse>
    </div>
  );
}
