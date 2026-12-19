import { test, expect } from "./fixtures";

/* ============================================================================
   Profile > Notifications (N-06), against the mocked API.
   GET/PATCH /notifications/preferences are answered here; nothing reaches a
   real backend (see fixtures.ts). A CI build without VITE_API_URL targets
   api.wellmindly.com, so those requests are made but fulfilled by the mock;
   the test fails if any response for a non-local host came over the network
   (a fulfilled route has no server address).
   ========================================================================= */

const PREFS = {
  sessionReminders: true,
  talkReplies: true,
  dailyCheckIn: false,
  quizNudges: false,
  dailyReminderTime: "20:00",
  timezone: null,
  quietHoursStart: "22:00",
  quietHoursEnd: "08:00",
  updatedAt: null,
};

// 44 px, less sub-pixel layout rounding (a min-h-11 box can measure 43.99997).
const MIN_TARGET = 44 - 0.01;

const VIEWPORTS = [
  { name: "375", width: 375, height: 812 },
  { name: "1440", width: 1440, height: 900 },
];

for (const vp of VIEWPORTS) {
  test.describe(`notification settings at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    let networkHits: Promise<string | null>[];
    let patches: unknown[];

    test.beforeEach(async ({ api, page, signIn }) => {
      networkHits = [];
      patches = [];
      page.on("response", (r) => {
        if (new URL(r.url()).hostname === "localhost") return;
        // A response that lands while the page closes (after afterEach has read
        // the list) can no longer report its address; serverAddr() then rejects
        // and, unhandled, failed the test. Every non-preview request has already
        // gone through the fixture's route (fulfilled or aborted), so it never
        // reached a real server; the check on the responses read in afterEach,
        // while the page is open, is unchanged.
        networkHits.push(r.serverAddr().then((addr) => (addr ? r.url() : null), () => null));
      });
      api.json("GET", "/notifications/preferences", { preferences: PREFS });
      await signIn();
    });

    test.afterEach(async () => {
      expect((await Promise.all(networkHits)).filter(Boolean)).toEqual([]);
    });

    test("loads, toggles with a saved toast, and has 44 px targets", async ({ api, page, pageErrors }) => {
      api.on("PATCH", "/notifications/preferences", async (route) => {
        const body = route.request().postDataJSON();
        patches.push(body);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ preferences: { ...PREFS, ...body } }),
        });
      });

      await page.goto("/dashboard?tab=profile");
      const reminders = page.getByRole("switch", { name: "Session reminders" });
      await expect(reminders).toHaveAttribute("aria-checked", "true");
      await expect(page.getByText("Phone notifications are coming in a later app update. Your choices are saved now.")).toBeVisible();

      for (const sw of await page.getByRole("switch").all()) {
        const box = await sw.boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(MIN_TARGET);
        expect(box!.height).toBeGreaterThanOrEqual(MIN_TARGET);
      }
      const fromBox = await page.getByLabel("From").boundingBox();
      expect(fromBox!.height).toBeGreaterThanOrEqual(MIN_TARGET);

      await reminders.click();
      await expect(reminders).toHaveAttribute("aria-checked", "false");
      await expect(page.getByText("Saved.")).toBeVisible();
      expect(patches).toHaveLength(1);
      expect(patches[0]).toMatchObject({ sessionReminders: false });
      // Only the changed field: the time zone is saved from its own button.
      expect(Object.keys(patches[0] as object)).toEqual(["sessionReminders"]);

      // Nothing saved: quiet hours run in UTC on the server, and this device's zone is offered.
      await expect(page.getByText(/Time zone: UTC\./)).toBeVisible();
      const useZone = page.getByRole("button", { name: "Use America/New_York" });
      expect((await useZone.boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TARGET);
      await useZone.click();
      await expect(page.getByText(/Time zone: America\/New_York\./)).toBeVisible();
      await expect(useZone).toHaveCount(0);
      expect(patches[1]).toEqual({ timezone: "America/New_York" });

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      expect(pageErrors).toEqual([]);
    });

    test("a failed save rolls the switch back with an error toast", async ({ api, page, pageErrors }) => {
      api.json("PATCH", "/notifications/preferences", { error: "Failed to save notification settings" }, 500);
      await page.goto("/dashboard?tab=profile");
      const replies = page.getByRole("switch", { name: "TalkMindly replies" });
      await expect(replies).toHaveAttribute("aria-checked", "true");
      await replies.click();
      await expect(page.getByText(/Couldn't save that/)).toBeVisible();
      await expect(replies).toHaveAttribute("aria-checked", "true");
      expect(pageErrors).toEqual([]);
    });

    test("Wellbeing check-in reminder: off by default, 44 px, and turning it on sends { quizNudges: true }", async ({ api, page, pageErrors }) => {
      api.on("PATCH", "/notifications/preferences", async (route) => {
        const body = route.request().postDataJSON();
        patches.push(body);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ preferences: { ...PREFS, ...body } }),
        });
      });
      await page.goto("/dashboard?tab=profile");
      const nudge = page.getByRole("switch", { name: "Wellbeing check-in reminder" });
      await expect(nudge).toHaveAttribute("aria-checked", "false");
      const box = await nudge.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(MIN_TARGET);
      expect(box!.height).toBeGreaterThanOrEqual(MIN_TARGET);
      await nudge.click();
      await expect(nudge).toHaveAttribute("aria-checked", "true");
      await expect(page.getByText("Saved.")).toBeVisible();
      expect(patches).toEqual([{ quizNudges: true }]);
      expect(pageErrors).toEqual([]);
    });

    test("quiet hours: equal times are refused before any request", async ({ api, page }) => {
      await page.goto("/dashboard?tab=profile");
      const to = page.getByLabel("To");
      await expect(to).toHaveValue("08:00");
      await to.fill("22:00");
      await to.blur();
      await expect(page.getByText("Start and end need to be different times.")).toBeVisible();
      expect(api.calls.filter((c) => c.startsWith("PATCH"))).toEqual([]);
    });
  });
}

test("reduced motion: the switch has no visible transition", async ({ api, page, signIn }) => {
  api.json("GET", "/notifications/preferences", { preferences: PREFS });
  await signIn();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dashboard?tab=profile");
  const track = page.getByRole("switch", { name: "Session reminders" }).locator("span").first();
  await expect(track).toBeVisible();
  // motion-safe: drops the transition; the global reduced-motion rule caps any other at 0.01ms.
  const durations = await track.evaluate((el) => getComputedStyle(el).transitionDuration);
  const ms = durations.split(",").map((d) => (d.trim().endsWith("ms") ? parseFloat(d) : parseFloat(d) * 1000));
  expect(Math.max(...ms)).toBeLessThanOrEqual(0.01);
});
