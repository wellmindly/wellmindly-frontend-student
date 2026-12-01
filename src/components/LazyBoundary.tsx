import { Component, Suspense, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./ui/Button";
import { AppSplash } from "./AppSplash";
import { Skeleton, SkeletonCard } from "./ui/Skeleton";
import { cn } from "../lib/cn";

/**
 * Loading and failure handling for lazily-loaded code.
 *
 * `<LazyBoundary>` wraps `React.lazy` children in Suspense plus an error
 * boundary. A chunk that fails to load (usually a stale tab after a deploy, or a
 * dropped connection) shows a calm "Reload" screen instead of a blank page.
 * Keep the crisis page out of this: it is imported eagerly so it never needs a
 * network round trip to appear.
 */

/**
 * Placeholder for a dashboard tab while its chunk arrives: a few card-shaped
 * skeletons, so the layout is already the right shape when content lands.
 * Hidden for the first 120ms so a cached chunk never flashes it.
 */
export function InlineFallback({ label = "Loading" }: { label?: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(true), 120);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div role="status" aria-live="polite" aria-label={label} className={cn("space-y-4 py-2", !visible && "invisible")}>
      <span className="sr-only">{label}</span>
      <Skeleton className="h-7 w-1/2" />
      <SkeletonCard />
      <SkeletonCard />
    </div>
  );
}

interface BoundaryProps {
  children: ReactNode;
  fullScreen?: boolean;
}

export class ChunkErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Lazy section failed:", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        className={cn(
          "flex flex-col items-center justify-center px-6 py-12 text-center",
          this.props.fullScreen ? "min-h-dvh bg-paper" : "min-h-[40vh]",
        )}
      >
        <h2 className="font-display text-lg font-semibold text-ink-900">This page didn't load</h2>
        <p className="measure-tight mt-2 text-sm text-ink-600">
          The app may have been updated, or your connection dropped. Reloading usually fixes it.
          Nothing you've saved is lost.
        </p>
        <Button variant="outline" className="mt-5" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}

export function LazyBoundary({
  children,
  fullScreen = false,
  label,
}: BoundaryProps & { label?: string }) {
  return (
    <ChunkErrorBoundary fullScreen={fullScreen}>
      <Suspense fallback={fullScreen ? <AppSplash label={label} /> : <InlineFallback label={label} />}>
        {children}
      </Suspense>
    </ChunkErrorBoundary>
  );
}

/**
 * Mounts `children` the first time `when` is true and keeps them mounted, so a
 * lazy modal's code is only fetched once someone asks for it but its exit
 * animation still plays.
 */
export function MountOnFirstUse({ when, children }: { when: boolean; children: ReactNode }) {
  const [used, setUsed] = useState(when);
  if (when && !used) setUsed(true);
  if (!used) return null;
  return (
    <ChunkErrorBoundary>
      <Suspense fallback={null}>{children}</Suspense>
    </ChunkErrorBoundary>
  );
}
