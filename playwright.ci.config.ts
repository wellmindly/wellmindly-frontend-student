import { defineConfig, devices } from "@playwright/test";

/* ============================================================================
   Playwright - CI suite for the safety-critical and core flows.

   Unlike `playwright.config.ts` (the manual measurement harness, which needs the
   dev server AND a running backend on :5000), this suite:

     - runs against the production BUILD served by `vite preview`;
     - never touches a backend: every request that is not for the preview
       origin is intercepted in `e2e-ci/fixtures.ts` and answered from a mock
       (anything not mocked gets a 404, anything that is not the API is aborted),
       so nothing in this suite can reach production.

   Run locally:  npm run build && npm run e2e:ci
   In CI:        npx playwright install --with-deps chromium  (see ci.yml)

   `PW_CHROMIUM_PATH` points at an already-installed Chromium for sandboxes that
   cannot download the browser Playwright pins. CI leaves it unset.
   ========================================================================= */

const PORT = 4173;

export default defineConfig({
  testDir: "./e2e-ci",
  // `.e2e.ts`, not `.spec.ts`: vitest's default include would pick up `.spec.`
  // files and try to run them in jsdom. See playwright.config.ts.
  testMatch: /.*\.e2e\.ts/,

  fullyParallel: true,
  workers: process.env.CI ? 2 : 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 30_000,
  expect: { timeout: 7_000 },

  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],

  use: {
    baseURL: `http://localhost:${PORT}`,
    // Fixed so the /crisis page opens on the same country everywhere.
    locale: "en-US",
    timezoneId: "America/New_York",
    trace: "off",
    screenshot: "off",
    video: "off",
  },

  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: process.env.PW_CHROMIUM_PATH
          ? { executablePath: process.env.PW_CHROMIUM_PATH }
          : {},
      },
    },
  ],

  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
