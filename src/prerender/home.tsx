import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import { AuthProvider } from "../context/AuthContext";
import { ToastProvider } from "../components/ui";
import { LandingPage } from "../pages/LandingPage";

/**
 * Build-time only (vite.config.ts, prerenderHome). Renders the landing page as a
 * signed-out visitor sees it on first paint, for dist/home.html. Never imported
 * by the app, so it is not in the client bundle.
 *
 * The providers mirror App.tsx for "/" (AuthProvider, MotionConfig, ToastProvider,
 * a router). Effects do not run here, so nothing reads localStorage or calls the
 * API. createRoot in main.tsx replaces this markup on load, exactly as it does
 * for the prerendered /privacy and /terms text.
 */
export function renderHomeMarkup(): string {
  return renderToString(
    <AuthProvider>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <MemoryRouter initialEntries={["/"]}>
            <LandingPage />
          </MemoryRouter>
        </ToastProvider>
      </MotionConfig>
    </AuthProvider>,
  );
}
