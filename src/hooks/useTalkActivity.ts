import { useCallback, useEffect, useRef, useState } from "react";
import api from "../services/api";
import {
  loadSeen,
  parseActivity,
  saveSeen,
  unseenItems,
  withNoteSeen,
} from "../lib/talkActivity";
import type { TalkActivityItem, TalkSeenState } from "../lib/talkActivity";

/** Coming back to the tab re-checks, but never more often than this. There is no timer. */
export const MIN_RECHECK_MS = 2 * 60 * 1000;

export interface TalkActivity {
  /** Own notes with replies the student has not opened yet, newest first. */
  items: TalkActivityItem[];
  hasNew: boolean;
  /** `at` is the time of the newest reply on screen (server time); defaults to now. */
  markSeen: (noteId: string, at?: string) => void;
}

/**
 * Quiet signal that someone replied to one of the student's notes.
 *
 * Checks once when the dashboard loads and again when the tab becomes visible
 * (at most every two minutes). Hidden tabs never ask. If the API answers 404 (an
 * older backend) the signal switches itself off for the session: no dot, no error.
 * Any other failure leaves things as they were.
 */
export function useTalkActivity(userId: string | undefined): TalkActivity {
  const [raw, setRaw] = useState<TalkActivityItem[]>([]);
  const [seenBox, setSeenBox] = useState<{ uid: string; state: TalkSeenState } | null>(null);
  // Load this user's seen state while rendering (React's "adjust state when a prop changes").
  if (userId && seenBox?.uid !== userId) setSeenBox({ uid: userId, state: loadSeen(userId) });
  const seen = userId && seenBox?.uid === userId ? seenBox.state : null;
  const seenRef = useRef<TalkSeenState | null>(null);
  const off = useRef(false);
  const inFlight = useRef(false);
  const lastCheck = useRef(0);

  const check = useCallback(
    async (force: boolean) => {
      if (!userId || off.current || inFlight.current || !seenRef.current) return;
      if (document.hidden) return;
      if (!force && Date.now() - lastCheck.current < MIN_RECHECK_MS) return;
      inFlight.current = true;
      lastCheck.current = Date.now();
      try {
        const res = await api.get("/talk/me/activity", { params: { since: seenRef.current.since } });
        setRaw(parseActivity(res.data));
      } catch (err) {
        const status = (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          off.current = true;
          setRaw([]);
        }
        // Anything else: keep what we had. No message; this is a nicety, not a feature to fail loudly.
      } finally {
        inFlight.current = false;
      }
    },
    [userId],
  );

  useEffect(() => {
    if (!userId) return;
    off.current = false;
    lastCheck.current = 0;
    seenRef.current = loadSeen(userId);
    void check(true);

    const onVisible = () => {
      if (!document.hidden) void check(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      seenRef.current = null;
      setRaw([]);
    };
  }, [userId, check]);

  const markSeen = useCallback(
    (noteId: string, at?: string) => {
      if (!userId || !seenRef.current) return;
      const when = at && !Number.isNaN(Date.parse(at)) ? at : new Date().toISOString();
      const next = withNoteSeen(seenRef.current, noteId, when);
      seenRef.current = next;
      saveSeen(userId, next);
      setSeenBox({ uid: userId, state: next });
    },
    [userId],
  );

  const items = seen ? unseenItems(raw, seen) : [];
  return { items, hasNew: items.length > 0, markSeen };
}
