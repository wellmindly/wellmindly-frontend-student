// Loaded only by home.html, the prerendered home page (src/lib/homeHtml.ts),
// as a plain same-origin script: the CSP allows no inline script. index.html,
// every other route and the native apps never load it.
//
// 1. A visitor with a stored session is about to be sent to the dashboard: mark
//    <html> so the prerendered landing page stays hidden (same check as
//    hasStoredSession() in src/components/HomeRoute.tsx), and boot at once.
// 2. Otherwise boot the app (which replaces the prerendered markup) once the
//    hero image, the page's Largest Contentful Paint, has been painted, or 1 s
//    after the HTML is parsed at most. The entry script is already downloading
//    (modulepreload), so on a slow phone this costs nothing: the image arrives
//    first anyway. It stops the app's start-up work from holding back the
//    first paint of the hero.
(function () {
  var signedIn = false;
  try {
    signedIn = !!(localStorage.getItem("token") && localStorage.getItem("user"));
  } catch (e) {
    // Storage blocked: treat as signed out.
  }
  if (signedIn) document.documentElement.setAttribute("data-has-session", "");

  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    var entry = document.querySelector('link[rel="modulepreload"][data-entry]');
    if (!entry) return;
    var script = document.createElement("script");
    script.type = "module";
    script.crossOrigin = "anonymous";
    script.src = entry.href;
    document.body.appendChild(script);
  }

  function start() {
    var hero = document.querySelector('[data-prerendered] img[fetchpriority="high"]');
    if (signedIn || !hero) return boot();
    setTimeout(boot, 1000);
    hero.addEventListener("error", boot);
    var types = (window.PerformanceObserver && PerformanceObserver.supportedEntryTypes) || [];
    if (types.indexOf("largest-contentful-paint") !== -1) {
      new PerformanceObserver(function (list, observer) {
        var entries = list.getEntries();
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].element === hero) {
            observer.disconnect();
            boot();
            return;
          }
        }
      }).observe({ type: "largest-contentful-paint", buffered: true });
    } else if (hero.decode) {
      // No paint timing (Safari): wait for the decode, then two frames.
      hero.decode().then(function () {
        requestAnimationFrame(function () {
          requestAnimationFrame(boot);
        });
      }, boot);
    } else {
      boot();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
