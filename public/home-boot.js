// Loaded only by home.html, the prerendered home page (src/lib/homeHtml.ts),
// as a plain same-origin script in <head>: the CSP allows no inline script.
// index.html, every other route and the native apps never load it.
//
// It only decides WHEN the app may replace the prerendered markup; the app's
// own module script is in home.html and loads on its own. main.tsx waits for
// the "ready" signal below only if this script ran (window.__wmHomeBoot), and
// for 2 s at most, so a failed load of this file never stops the app.
//
// 1. A visitor with a stored session is about to be sent to the dashboard: mark
//    <html> so the prerendered landing page stays hidden (same check as
//    hasStoredSession() in src/components/HomeRoute.tsx), and signal at once.
// 2. Otherwise signal once the hero image, the page's Largest Contentful
//    Paint, has been painted, or 1 s after the HTML is parsed at most. On a
//    slow phone the image arrives before the lower-priority app script anyway;
//    this stops the app's start-up work from holding back the hero's paint.
(function () {
  window.__wmHomeBoot = true;

  var signedIn = false;
  try {
    signedIn = !!(localStorage.getItem("token") && localStorage.getItem("user"));
  } catch (e) {
    // Storage blocked: treat as signed out.
  }
  if (signedIn) document.documentElement.setAttribute("data-has-session", "");

  function ready() {
    if (window.__wmHomeReady) return;
    window.__wmHomeReady = true;
    window.dispatchEvent(new Event("wellmindly:home-ready"));
  }
  if (signedIn) return ready();

  function start() {
    var hero = document.querySelector('[data-prerendered] img[fetchpriority="high"]');
    if (!hero) return ready();
    setTimeout(ready, 1000);
    hero.addEventListener("error", ready);
    var types = (window.PerformanceObserver && PerformanceObserver.supportedEntryTypes) || [];
    if (types.indexOf("largest-contentful-paint") !== -1) {
      new PerformanceObserver(function (list, observer) {
        var entries = list.getEntries();
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].element === hero) {
            observer.disconnect();
            ready();
            return;
          }
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } else if (hero.decode) {
      // No paint timing (Safari): wait for the decode, then two frames.
      hero.decode().then(function () {
        requestAnimationFrame(function () {
          requestAnimationFrame(ready);
        });
      }, ready);
    } else {
      ready();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
