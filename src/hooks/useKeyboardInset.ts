import { useEffect, useRef, useState } from "react";

/** Real on-screen keyboards are well over this; toolbar collapse is well under. */
export const KEYBOARD_MIN_PX = 120;

export interface KeyboardMetrics {
  /** Layout viewport height (window.innerHeight). */
  layoutHeight: number;
  /** Visible viewport height (visualViewport.height). */
  viewportHeight: number;
  /** How far the visible viewport has been panned down (visualViewport.offsetTop). */
  offsetTop: number;
  /** Tallest layout viewport seen at this width, i.e. the keyboard-closed height. */
  baselineHeight: number;
}

/**
 * Pure maths behind the hook, so it can be unit tested.
 *
 * - `inset`: the part of the layout viewport the keyboard covers. Non-zero on
 *   iOS Safari, where the keyboard overlays the page instead of resizing it.
 * - `open`: a keyboard is up. Also true when the webview itself shrank (the
 *   Capacitor native resize mode), where `inset` is correctly 0 because the
 *   layout already moved out of the way.
 */
export function computeKeyboard(m: KeyboardMetrics): { inset: number; open: boolean } {
  const raw = Math.round(m.layoutHeight - m.viewportHeight - m.offsetTop);
  const inset = raw >= KEYBOARD_MIN_PX ? raw : 0;
  const shrunk = m.baselineHeight - m.viewportHeight >= KEYBOARD_MIN_PX;
  return { inset, open: inset > 0 || shrunk };
}

const CLOSED = { inset: 0, open: false };

/** Tracks the on-screen keyboard through `window.visualViewport`. */
export function useKeyboardState(enabled = true) {
  const [state, setState] = useState(CLOSED);
  const baseline = useRef({ width: 0, height: 0 });

  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!enabled || !vv) {
      setState(CLOSED);
      return;
    }
    let raf = 0;
    const measure = () => {
      raf = 0;
      if (baseline.current.width !== window.innerWidth) {
        baseline.current = { width: window.innerWidth, height: 0 };
      }
      baseline.current.height = Math.max(baseline.current.height, window.innerHeight, vv.height);
      const next = computeKeyboard({
        layoutHeight: window.innerHeight,
        viewportHeight: vv.height,
        offsetTop: vv.offsetTop,
        baselineHeight: baseline.current.height,
      });
      setState((prev) => (prev.inset === next.inset && prev.open === next.open ? prev : next));
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [enabled]);

  return state;
}
