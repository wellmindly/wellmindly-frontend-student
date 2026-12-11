/**
 * True while the landing page is rendered to HTML at build time (no document)
 * and when the app starts on top of that HTML (home.html, src/lib/homeHtml.ts).
 * Read once, when the bundle runs, before createRoot replaces the prerendered
 * markup.
 *
 * Entrance animations use it to start in their final state (`initial={false}`).
 * The prerendered HTML is shown before the app starts (and to anyone without
 * JavaScript), so it must never carry opacity:0: that would hide the heading,
 * the buttons and the in-page crisis link. And once the app takes over, fading
 * in text that was already on screen would make it blink.
 */
export const skipEntranceAnimation: boolean =
  typeof document === "undefined" || document.querySelector("[data-prerendered]") !== null;
