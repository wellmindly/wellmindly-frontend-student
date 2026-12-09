import { Link, useNavigate } from "react-router-dom";
import { Compass } from "lucide-react";
import { LandingHeader } from "../components/landing/LandingHeader";
import { LandingFooter } from "../components/landing/LandingFooter";
import { EmptyState } from "../components/ui/EmptyState";
import { useAuth } from "../context/AuthContext";
import { usePageMeta, useNoIndex, PAGE_META } from "../lib/pageMeta";

/** Shown for any URL no route matches, instead of silently landing on the home page. */
export function NotFoundPage() {
  usePageMeta(PAGE_META.notFound);
  useNoIndex();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-paper font-sans text-ink-900">
      <LandingHeader onCrisisClick={() => navigate("/crisis")} />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-xl flex-1 px-6 py-16">
        <EmptyState
          headingLevel={1}
          icon={<Compass />}
          title="We can't find that page"
          description="The link may be old or mistyped. Nothing is wrong with your account."
          action={{
            label: isAuthenticated ? "Go to your dashboard" : "Back to home",
            onClick: () => navigate(isAuthenticated ? "/dashboard" : "/"),
          }}
        />
        <p className="text-center text-sm text-ink-600">
          Need support right now?{" "}
          <Link
            to="/crisis"
            className="font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
          >
            Find a helpline
          </Link>
        </p>
      </main>
      <LandingFooter onCrisisClick={() => navigate("/crisis")} />
    </div>
  );
}
