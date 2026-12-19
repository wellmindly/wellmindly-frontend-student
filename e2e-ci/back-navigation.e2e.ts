import { test, expect, settle } from "./fixtures";
import type { Page } from "@playwright/test";

/* ============================================================================
   Back navigation in the dashboard (S-28), driven with history.back(), which is
   what the Android back button does once no sheet or drawer is open.

     - From any tab other than Home, back goes to Home; from Home, back leaves.
     - Back in an open Talk room returns to the room list.
     - Back in a quiz returns to the quiz list; after an answer it asks first
       ("Leave this quiz?"), and back or Escape on that sheet means Keep going.
     - Each tab keeps its scroll position.
   ========================================================================= */

const back = (page: Page) => page.evaluate(() => history.back());
const nav = (page: Page) => page.getByRole("navigation", { name: "Primary" });
const go = (page: Page, label: string) => nav(page).getByRole("button", { name: label, exact: true }).or(nav(page).getByRole("link", { name: label, exact: true })).first().click();

/* WebKit reports a fetch that navigation aborted (leaving a tab mid-request)
   as "<url> due to access control checks." (the page error carries no "Fetch
   API cannot load" prefix; the console line does). That is the browser
   cancelling our own request, not an app error, so this spec's error check
   skips exactly that message for an /api URL, with or without the prefix, and
   nothing else. */
const ABORTED_API_FETCH = /^(?:Fetch API cannot load )?(?:https?:)?\/{1,2}[^\s/]+\/api\/\S* due to access control checks\.?$/;
const realErrors = (errors: string[]) => errors.filter((e) => !ABORTED_API_FETCH.test(e));

async function expectHome(page: Page) {
  await expect(page).toHaveTitle(/^Home /);
  await expect(page).toHaveURL(/\/dashboard(\?tab=overview)?$/);
}

const now = new Date().toISOString();
const note = {
  id: "n1", isMine: false, nickname: "Calm Otter", avatar: "panda", content: "Exams next week and I can't focus.",
  status: "APPROVED", moderationReason: null, meTooCount: 0, createdAt: now, replies: [], reactions: [],
};

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(`back navigation (${reducedMotion} motion)`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion });

    test.beforeEach(async ({ api, signIn, page }) => {
      api
        .json("GET", "/talk/profile", { talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true })
        .json("GET", "/talk/rooms", [{ id: "room-1", name: "Exam stress", description: "Deadlines and results." }])
        .json("GET", "/talk/rooms/room-1/notes", [note])
        .json("GET", "/v1/students/sessions/me", { success: true, data: [], meta: { serverTime: now } })
        .json("GET", "/v1/students/counselors", { success: true, data: [] });
      await signIn();
      // A page before the dashboard, so "back from Home leaves" is observable.
      await page.goto("/about");
      await settle(page);
    });

    test("back from any tab goes Home, and back from Home leaves the dashboard", async ({ page, pageErrors }) => {
      await page.goto("/dashboard");
      await expectHome(page);
      await go(page, "Sessions");
      await expect(page).toHaveTitle(/^Sessions /);
      await go(page, "Talk");
      await expect(page).toHaveTitle(/^Talk /);
      await go(page, "Quizzes");
      await expect(page).toHaveTitle(/^Quizzes /);
      await expect(page).toHaveURL(/\?tab=discover$/);

      await back(page);
      await expectHome(page);
      await back(page);
      await expect(page).toHaveURL(/\/about$/);
      expect(realErrors(pageErrors)).toEqual([]);
    });

    test("Home in the nav is a step back, not a new entry", async ({ page }) => {
      await page.goto("/dashboard");
      await go(page, "Talk");
      await expect(page).toHaveTitle(/^Talk /);
      await go(page, "Home");
      await expectHome(page);
      await back(page);
      await expect(page).toHaveURL(/\/about$/);
    });

    test("a deep link keeps its ?tab= and back still goes Home first", async ({ page }) => {
      await page.goto("/dashboard?tab=sessionbooking");
      await expect(page).toHaveTitle(/^Sessions /);
      await expect(page).toHaveURL(/\?tab=sessionbooking$/);
      await back(page);
      await expectHome(page);
      await back(page);
      await expect(page).toHaveURL(/\/about$/);
    });

    test("back in a Talk room returns to the room list, then Home", async ({ page }) => {
      await page.goto("/dashboard");
      await go(page, "Talk");
      await page.getByText("Exam stress").first().click();
      await expect(page.getByRole("button", { name: "Back to rooms" })).toBeVisible();

      await back(page);
      await expect(page.getByRole("button", { name: "Back to rooms" })).toHaveCount(0);
      await expect(page.getByText("Exam stress").first()).toBeVisible();
      await expect(page).toHaveTitle(/^Talk /);

      await back(page);
      await expectHome(page);
    });

    test("back in a quiz with no answers returns to the quiz list, then Home", async ({ page }) => {
      await page.goto("/dashboard");
      await go(page, "Quizzes");
      await page.getByRole("button", { name: /Personality profile/ }).first().click();
      await expect(page.locator('[aria-label^="Question 1 of"]')).toBeVisible();

      await back(page);
      await expect(page.locator('[aria-label^="Question "]')).toHaveCount(0);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /Personality profile/ }).first()).toBeVisible();
      await expect(page).toHaveURL(/\?tab=discover$/);

      await back(page);
      await expectHome(page);
    });

    test("after an answer, back asks first; back or Escape keeps going; Leave returns to the list", async ({ page }) => {
      await page.goto("/dashboard");
      await go(page, "Quizzes");
      await page.getByRole("button", { name: /Personality profile/ }).first().click();
      await page.locator('[aria-label^="Question 1 of"] button').first().click();
      await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();

      const sheet = page.getByRole("dialog");
      await back(page);
      await expect(sheet).toBeVisible();
      await expect(sheet).toContainText("Leave this quiz?");
      await expect(sheet).toContainText("Your answers so far won't be saved.");
      await expect(sheet.getByRole("button", { name: "Keep going" })).toBeVisible();
      await expect(sheet.getByRole("button", { name: "Leave" })).toBeVisible();

      // Back on the sheet means Keep going: the quiz is where it was.
      await back(page);
      await expect(sheet).toHaveCount(0);
      await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();
      await expect(page).toHaveURL(/\?tab=discover$/);

      // Escape means Keep going too.
      await back(page);
      await expect(sheet).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
      await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();

      // Keep going button.
      await back(page);
      await sheet.getByRole("button", { name: "Keep going" }).click();
      await expect(sheet).toHaveCount(0);
      await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();

      // Leave: back to the quiz list, and back again goes Home.
      await back(page);
      await sheet.getByRole("button", { name: "Leave" }).click();
      await expect(page.locator('[aria-label^="Question "]')).toHaveCount(0);
      await expect(page.getByRole("button", { name: /Personality profile/ }).first()).toBeVisible();
      await back(page);
      await expectHome(page);
    });

    test("the two-week check-in: Leave after an answer goes Home", async ({ page }) => {
      await page.goto("/dashboard");
      await page.goto("/dashboard?tab=checkin");
      await page.locator('[aria-label^="Question 1 of"] button').first().click();
      await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();
      await back(page);
      const sheet = page.getByRole("dialog");
      await expect(sheet).toContainText("Leave this quiz?");
      await sheet.getByRole("button", { name: "Leave" }).click();
      await expectHome(page);
    });

    test("each tab keeps its scroll position", async ({ page }) => {
      await page.goto("/dashboard");
      await expectHome(page);
      const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      test.skip(max < 200, "Home is too short to scroll at this size");
      // Mid-page, not the very end, so a position saved at the bottom edge is
      // not clamped if Home lays out slightly shorter on the way back. Exact to
      // 1 px: a tab tap used to flick back to Home for a frame mid-scroll, and
      // WebKit then saved Home a few px off (cumulative on every visit).
      const target = Math.min(400, max - 100);
      await page.evaluate((y) => scrollTo(0, y), target);
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(target);

      await go(page, "Talk");
      await expect(page).toHaveTitle(/^Talk /);
      // A tab not seen yet starts at the top.
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

      await go(page, "Home");
      await expectHome(page);
      await expect.poll(() => page.evaluate((t) => Math.abs(scrollY - t), target)).toBeLessThanOrEqual(1);

      // The same through back.
      await go(page, "Sessions");
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
      await back(page);
      await expectHome(page);
      await expect.poll(() => page.evaluate((t) => Math.abs(scrollY - t), target)).toBeLessThanOrEqual(1);
    });
  });
}

test.describe("desktop quiz: All tests", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("All tests asks first after an answer, like the close button and back", async ({ page, signIn }) => {
    await signIn();
    await page.goto("/dashboard?tab=discover");
    await page.getByRole("button", { name: /Personality profile/ }).first().click();
    await page.locator('[aria-label^="Question 1 of"] button').first().click();
    await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();

    await page.getByRole("button", { name: "All tests" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("Leave this quiz?");
    await sheet.getByRole("button", { name: "Keep going" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();

    await page.getByRole("button", { name: "All tests" }).click();
    await sheet.getByRole("button", { name: "Leave" }).click();
    await expect(page.locator('[aria-label^="Question "]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Personality profile/ }).first()).toBeVisible();
  });
});
