import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "./ui";

/**
 * Says so when the phone loses its connection, instead of leaving each screen
 * to fail on its own. The notice stays until the connection is back, and
 * points to the crisis page, whose helplines are bundled with the app and work
 * offline. No analytics: nothing here is tracked.
 */
export function OfflineNotice() {
  const { toast, dismiss } = useToast();
  const navigate = useNavigate();
  const shown = useRef<number | null>(null);

  useEffect(() => {
    const offline = () => {
      if (shown.current !== null) return;
      shown.current = toast("You're offline. Some things won't load until you reconnect.", {
        tone: "warning",
        duration: 0,
        // Not pushed out of the stack by other toasts while still offline.
        pinned: true,
        action: { label: "Helplines", onClick: () => navigate("/crisis") },
      });
    };
    const online = () => {
      if (shown.current === null) return;
      dismiss(shown.current);
      shown.current = null;
      toast("You're back online.", { tone: "success", duration: 2500 });
    };
    if (typeof navigator !== "undefined" && navigator.onLine === false) offline();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [toast, dismiss, navigate]);

  return null;
}
