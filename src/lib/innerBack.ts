import { useEffect, useLayoutEffect, useRef } from "react";

/* ============================================================================
   innerBack.ts - "back" inside a dashboard tab
   ----------------------------------------------------------------------------
   The dashboard keeps at most two history entries: Home, and one entry for
   whichever other tab is open. Back from a tab therefore always lands on Home.
   Some tabs have a step inside them that back should undo first: an open Talk
   room goes back to the room list, a quiz goes back to the quiz list. Those
   views register a handler here. When back lands on Home, useDashboard asks
   the handlers (newest first); one that returns true has handled it, and the
   tab's history entry is put back so the student stays where they were.
   ========================================================================= */

type InnerBackHandler = () => boolean;
const handlers: InnerBackHandler[] = [];

export function registerInnerBack(handler: InnerBackHandler): () => void {
  handlers.push(handler);
  return () => {
    const i = handlers.indexOf(handler);
    if (i !== -1) handlers.splice(i, 1);
  };
}

/** Runs the handlers newest first. True when one of them handled back. */
export function runInnerBack(): boolean {
  for (let i = handlers.length - 1; i >= 0; i--) {
    if (handlers[i]()) return true;
  }
  return false;
}

/**
 * Registers `handler` while `active`. The latest handler is always the one
 * called, so it can read current state without re-registering every render.
 */
export function useInnerBack(handler: InnerBackHandler, active = true): void {
  const ref = useRef(handler);
  useLayoutEffect(() => {
    ref.current = handler;
  });
  useEffect(() => {
    if (!active) return;
    return registerInnerBack(() => ref.current());
  }, [active]);
}
