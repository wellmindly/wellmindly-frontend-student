import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { SplashScreen } from "@capacitor/splash-screen";
import { Keyboard, KeyboardResize } from "@capacitor/keyboard";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

/* ============================================================================
   native.ts - the thin native-integration layer
   ----------------------------------------------------------------------------
   The student app ships to the web AND to the Capacitor Android and iOS apps from the same
   React build. On the web every function here is a no-op, so callers never need
   to branch. On device these are the touches that separate a native app from a
   wrapped webpage: haptic feedback, a themed status bar, a real cold-start
   splash, keyboard resize, and a hardware back button that closes the open
   sheet first.

   Every native call is fire-and-forget and error-swallowed: a missing plugin or
   a failed bridge call must never take down a UI interaction. Polish is optional;
   the tap it decorates is not.
   ========================================================================= */

const native = Capacitor.isNativePlatform();

export const isNativeApp = (): boolean => native;

/** 'ios' | 'android' | 'web', straight from Capacitor. */
export const getNativePlatform = (): string => Capacitor.getPlatform();

/** Run a native call, swallowing rejection. No-op on web. */
function run(fn: () => Promise<unknown> | void): void {
  if (!native) return;
  try {
    const result = fn();
    if (result && typeof (result as Promise<unknown>).catch === "function") {
      (result as Promise<unknown>).catch(() => {});
    }
  } catch {
    /* plugin unavailable or bridge error - never let native polish throw */
  }
}

/* ------------------------------------------------------------------ haptics */
/* Light tap for primary actions and tab changes, and the OS "success" pattern
   for a completed action (check-in saved, feedback sent). Skipped when the
   student asked the OS for reduced motion: that setting is the closest signal
   we have for "less sensory feedback", and haptics are never load-bearing. */
function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
}
export const hapticTap = (): void => {
  if (prefersReducedMotion()) return;
  run(() => Haptics.impact({ style: ImpactStyle.Light }));
};
export const hapticSuccess = (): void => {
  if (prefersReducedMotion()) return;
  run(() => Haptics.notification({ type: NotificationType.Success }));
};

/* --------------------------------------------------------------- status bar */
/* "light" = a light app surface, so the OS needs dark icons (SystemBarsStyle.Light).
   "dark"  = the immersive dark surface (TalkMindly), so it needs light icons.
   Uses Capacitor core's SystemBars, not @capacitor/status-bar: that plugin
   calls window colour/overlay APIs deprecated in Android 15 (Play flags them). */
export function setStatusBarTheme(theme: "light" | "dark"): void {
  run(() => SystemBars.setStyle({ style: theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light }));
}

/* ------------------------------------------------------------------- splash */
export const hideSplash = (): void => run(() => SplashScreen.hide());

/* ------------------------------------------------------------- back button */
/* A stack of consumers, most-recent-first. A handler returns true when it has
   handled the back press (e.g. closed a drawer); the global listener then stops.
   If nobody consumes it, we walk the SPA history, and exit the app only when
   there is nowhere left to go - the platform-correct Android behaviour. */
type BackHandler = () => boolean;
const backHandlers: BackHandler[] = [];

/* Open overlays that are not registered handlers: every Sheet (and so every
   modal built on it), the cookie settings dialog and the public-site menu. They
   all close on Escape already, so back sends them an Escape instead of each one
   wiring up its own listener. Returns true only when something actually closed:
   a dialog that ignores Escape leaves the event un-prevented, and back then
   goes on to navigate as usual instead of being swallowed. */
export function closeTopOverlay(doc: Document = document): boolean {
  const dialogs = doc.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]');
  if (dialogs.length > 0) {
    const top = dialogs[dialogs.length - 1];
    const target = top.contains(doc.activeElement) ? (doc.activeElement as HTMLElement) : top;
    const escape = new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true });
    target.dispatchEvent(escape);
    if (escape.defaultPrevented) return true;
  }
  const menuToggle = doc.querySelector<HTMLElement>('[aria-controls="landing-mobile-nav"][aria-expanded="true"]');
  if (menuToggle) {
    menuToggle.click();
    return true;
  }
  return false;
}

/** Leaves the app (Android back on Home). No-op on the web. */
export const exitApp = (): void => run(() => CapApp.exitApp());

export function registerBackHandler(handler: BackHandler): () => void {
  backHandlers.push(handler);
  return () => {
    const i = backHandlers.indexOf(handler);
    if (i !== -1) backHandlers.splice(i, 1);
  };
}

/* --------------------------------------------------------------- bootstrap */
/* Called once, before render. Sets up the status bar, keyboard resize, and the
   hardware back button. Idempotent and safe to call on web (no-op). */
export function initNativeShell(): void {
  if (!native) return;

  // Lets index.css apply native-only rules (no overscroll glow, non-selectable
  // chrome) without those leaking into the web build from the same bundle.
  document.documentElement.classList.add("native");

  // Status bar and insets are handled by Capacitor core's SystemBars
  // (insetsHandling "css"): on Android 15+ with a current WebView the page draws
  // edge-to-edge and env(safe-area-inset-*) / --safe-area-inset-* carry the real
  // insets; on older WebViews Capacitor pads the WebView itself instead. Below
  // Android 15 the app is not edge-to-edge, so nothing sits under the bars.
  run(() => SystemBars.setStyle({ style: SystemBarsStyle.Light }));

  // Resize the whole webview when the keyboard opens so the fixed bottom nav
  // and inputs ride above it instead of being covered.
  run(() => Keyboard.setResizeMode({ mode: KeyboardResize.Native }));
  run(() => Keyboard.setAccessoryBarVisible({ isVisible: false })); // iOS-only, no-ops elsewhere

  // `keyboard-open` on <html> while the keyboard is up. index.css uses it to drop
  // the bottom safe-area padding (the keyboard covers the home indicator, so
  // the gap would float above the keys) and to hide the bottom tab bar the way
  // native tab bars do, which gives the field being typed in the room.
  const root = document.documentElement;
  run(() => Keyboard.addListener("keyboardWillShow", () => root.classList.add("keyboard-open")));
  run(() => Keyboard.addListener("keyboardWillHide", () => root.classList.remove("keyboard-open")));
  // Once the webview has resized, keep the focused field on screen. "nearest"
  // scrolls only when it is actually hidden, and never animates.
  run(() =>
    Keyboard.addListener("keyboardDidShow", () => {
      const el = document.activeElement;
      if (el instanceof HTMLElement && el.matches("input, textarea, select, [contenteditable='true']")) {
        el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
      }
    }),
  );

  // `canGoBack` comes from the WebView itself. `window.history.length` cannot
  // stand in for it: it counts forward entries too and never shrinks on back,
  // so after a single navigation the app could never be exited with back.
  run(() =>
    CapApp.addListener("backButton", ({ canGoBack }) => {
      // A sheet or dialog sits above everything else, so it closes first.
      if (closeTopOverlay()) return;
      for (let i = backHandlers.length - 1; i >= 0; i--) {
        if (backHandlers[i]()) return;
      }
      if (canGoBack) {
        window.history.back();
      } else {
        run(() => CapApp.exitApp());
      }
    }),
  );
}
