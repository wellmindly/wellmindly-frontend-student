import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.ci.config";

/* ============================================================================
   The iOS-relevant part of the CI suite in WebKit, the engine behind the iOS
   app's WKWebView: crisis safety, back navigation and the iPhone safe-area /
   sign-in history checks. Same build, same mocked API and the same blocked
   network as playwright.ci.config.ts; only the browser differs.

   Run locally:  npm run build && npx playwright install webkit && npm run e2e:webkit
   ========================================================================= */

export default defineConfig({
  ...base,
  testMatch: /(crisis-safety|back-navigation|ios-parity)\.e2e\.ts/,
  projects: [
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"], timezoneId: "America/New_York", locale: "en-US" },
    },
  ],
});
