import { lazy, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AppSplash } from "./components/AppSplash";
import { HomeRoute } from "./components/HomeRoute";
import { ToastProvider } from "./components/ui";
import { useScrollTopOnChange } from "./lib/a11y";
import { hideSplash } from "./lib/native";
import { safeRedirectPath } from "./lib/safeRedirect";
import { AnalyticsTracker } from "./components/AnalyticsTracker";
import { CookieConsentBanner } from "./components/CookieConsentBanner";
import { OfflineNotice } from "./components/OfflineNotice";

/* ----------------------------------------------------------------------------
   Route-level code splitting.

   A cold visitor lands on `/`, so only the landing page stays in the entry
   chunk. Everything else - including login, which drags in the Google OAuth
   SDK, and the dashboard, which pulls the quiz engine, chat UI and booking flow
   - loads on demand. This is what the >500kB build warning was about.
-------------------------------------------------------------------------- */
import { LandingPage } from "./pages/LandingPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { TrustRedirect } from "./pages/TrustRedirect";
// Eager on purpose: /crisis is a safety surface and must render on a bad
// connection, with no lazy chunk to fetch.
import { CrisisPage } from "./pages/CrisisPage";
import { loadDashboard } from "./lib/prefetch";
import { LazyBoundary } from "./components/LazyBoundary";

const LoginPage = lazy(() =>
  import("./pages/Login").then((m) => ({ default: m.LoginPage })),
);

const Dashboard = lazy(() => loadDashboard().then((m) => ({ default: m.Dashboard })));
const StudyDetailsPage = lazy(() =>
  import("./pages/StudyDetailsPage").then((m) => ({ default: m.StudyDetailsPage })),
);
const ResourcesPage = lazy(() =>
  import("./pages/ResourcesPage").then((m) => ({ default: m.ResourcesPage })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })),
);
const ContactPage = lazy(() =>
  import("./pages/ContactPage").then((m) => ({ default: m.ContactPage })),
);
const UniversityPage = lazy(() =>
  import("./pages/UniversityPage").then((m) => ({ default: m.UniversityPage })),
);
const CounselorsPage = lazy(() =>
  import("./pages/CounselorsPage").then((m) => ({ default: m.CounselorsPage })),
);
const PrivacyPage = lazy(() =>
  import("./pages/PrivacyPage").then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() =>
  import("./pages/TermsPage").then((m) => ({ default: m.TermsPage })),
);
const DeleteAccountPage = lazy(() =>
  import("./pages/DeleteAccountPage").then((m) => ({ default: m.DeleteAccountPage })),
);
const VerifySubscriptionPage = lazy(() =>
  import("./pages/VerifySubscriptionPage").then((m) => ({ default: m.VerifySubscriptionPage })),
);

/**
 * /discover is no longer a public page: the quizzes and "My collection" only
 * make sense with an account. Old links (and `?start=` / `?showResult=` deep
 * links) go to the dashboard; signed-out visitors sign in first and land there.
 */
function DiscoverRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <AppSplash label="Loading" />;

  const params = new URLSearchParams(location.search);
  const showResult = params.get("showResult") || params.get("testId");
  const wantsCheckin = showResult === "checkin" || params.get("start") === "checkin";
  const tab = wantsCheckin ? "checkin" : "discover";
  const target = showResult
    ? `/dashboard?tab=${tab}&showResult=${encodeURIComponent(showResult)}`
    : `/dashboard?tab=${tab}`;

  if (user) return <Navigate to={target} replace />;
  return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />;
}

function ScrollToTopOnNavigate() {
  const { pathname } = useLocation();
  useScrollTopOnChange(pathname);
  return null;
}

function LoginRoute({ initialMode }: { initialMode?: "login" | "register" }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) return <AppSplash label="Signing you in" />;

  if (user) {
    const params = new URLSearchParams(location.search);
    const redirectParam = safeRedirectPath(params.get("redirect"));
    const testIdParam = params.get("testId") || params.get("showResult");
    if (redirectParam) {
      const target = testIdParam && !redirectParam.includes("showResult=")
        ? `${redirectParam}${redirectParam.includes("?") ? "&" : "?"}showResult=${encodeURIComponent(testIdParam)}`
        : redirectParam;
      return <Navigate to={target} replace />;
    }
    if (testIdParam) {
      const tab = testIdParam === "checkin" ? "checkin" : "discover";
      return <Navigate to={`/dashboard?tab=${tab}&showResult=${encodeURIComponent(testIdParam)}`} replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }
  return <LoginPage initialMode={initialMode} />;
}

function App() {
  useEffect(() => {
    hideSplash();
  }, []);

  return (
    <AuthProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <ErrorBoundary>
            <BrowserRouter basename={import.meta.env.BASE_URL}>
              <ScrollToTopOnNavigate />
              <AnalyticsTracker />
              <OfflineNotice />
              <LazyBoundary fullScreen>

                <Routes>
                  <Route path="/" element={<HomeRoute landing={<LandingPage />} />} />
                  <Route path="/login" element={<LoginRoute />} />
                  <Route path="/register" element={<LoginRoute initialMode="register" />} />
                  <Route path="/signup" element={<LoginRoute initialMode="register" />} />
                  <Route path="/discover" element={<DiscoverRoute />} />
                  <Route path="/resources" element={<ResourcesPage />} />
                  <Route path="/crisis" element={<CrisisPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/university" element={<UniversityPage />} />
                  <Route path="/counselors" element={<CounselorsPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/trust" element={<TrustRedirect />} />
                  <Route path="/delete-account" element={<DeleteAccountPage />} />
                  <Route path="/verify-subscription" element={<VerifySubscriptionPage />} />
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute allowedRoles={["STUDENT"]}>
                        <Dashboard />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/welcome/studies"
                    element={
                      <ProtectedRoute allowedRoles={["STUDENT"]}>
                        <StudyDetailsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </LazyBoundary>
              {/* After the routes so a page's skip link is the first tab stop; the banner is position:fixed, so this does not move it. */}
              <CookieConsentBanner />
            </BrowserRouter>
          </ErrorBoundary>
        </ToastProvider>
      </MotionConfig>
    </AuthProvider>
  );
}

export default App;
