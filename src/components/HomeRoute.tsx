import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { AppSplash } from "./AppSplash";
import { safeLocal } from "../lib/safeStorage";

/** True when the browser holds a signed-in session that AuthProvider is still checking. */
function hasStoredSession(): boolean {
  return Boolean(safeLocal.get("token") && safeLocal.get("user"));
}

/**
 * `/` is the marketing page for signed-out visitors and everyone who is not a
 * student. A signed-in student goes straight to their dashboard: this is also
 * where the Capacitor app boots, so it opens on the app, not on an ad for it.
 * Signed-out visitors never wait on the auth check; only a stored session does.
 */
export function HomeRoute({ landing }: { landing: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading && hasStoredSession()) return <AppSplash label="Opening your dashboard" />;
  if (user?.role === "STUDENT") return <Navigate to="/dashboard" replace />;
  return <>{landing}</>;
}
