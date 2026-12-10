import { test, expect } from "./fixtures";

/* ============================================================================
   Core flows: the pages a student reaches first must render, at phone and
   desktop width, without an uncaught exception.
   ========================================================================= */

const VIEWPORTS = [
  { name: "375", width: 375, height: 812 },
  { name: "1440", width: 1440, height: 900 },
];

// The seven tabs of the student dashboard (src/components/dashboard/navLabels.ts).
const DASHBOARD_TABS = [
  { tab: "overview", title: "Home" },
  { tab: "checkin", title: "Two-week check-in" },
  { tab: "assessments", title: "My results" },
  { tab: "discover", title: "Quizzes" },
  { tab: "writemindly", title: "Write" },
  { tab: "talkmindly", title: "Talk" },
  { tab: "sessionbooking", title: "Sessions" },
];

test("landing page leads to the sign-in page", async ({ page, pageErrors }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();

  await page.getByRole("link", { name: "Sign In" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page).toHaveTitle(/Sign in/);
  await expect(page.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel(/email/i).first()).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("an unknown path shows the not-found page, with a way back and a helpline", async ({ page, pageErrors }) => {
  await page.goto("/this-page-does-not-exist");
  await expect(page.getByRole("heading", { level: 1, name: "We can't find that page" })).toBeVisible();
  await expect(page).toHaveTitle(/Page not found/);
  await expect(page.getByRole("link", { name: "Find a helpline" })).toHaveAttribute("href", "/crisis");

  await page.getByRole("button", { name: "Back to home" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(pageErrors).toEqual([]);
});

test("/resources jump links scroll to their section", async ({ page, pageErrors }) => {
  await page.goto("/resources");
  const nav = page.getByRole("navigation", { name: "On this page" });
  await expect(nav).toBeVisible();

  const target = page.locator("#res-plan");
  await expect(target).toBeAttached();
  await nav.getByRole("link", { name: "Safety plan" }).click();
  await expect(target).toBeInViewport();
  expect(pageErrors).toEqual([]);
});

for (const vp of VIEWPORTS) {
  test.describe(`dashboard tabs at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test.beforeEach(async ({ api, signIn }) => {
      api
        .json("GET", "/talk/profile", { talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true })
        .json("GET", "/talk/rooms", [{ id: "room-1", name: "General", description: "Anything on your mind." }]);
      await signIn();
    });

    for (const { tab, title } of DASHBOARD_TABS) {
      test(`${tab} renders`, async ({ page, pageErrors }) => {
        await page.goto(`/dashboard?tab=${tab}`);
        await expect(page).toHaveTitle(new RegExp(`^${title} `));
        await expect(page.locator("main").first()).toBeVisible();
        await expect(page.getByRole("heading").first()).toBeVisible();
        // Not bounced to sign-in, and nothing scrolls sideways.
        await expect(page).toHaveURL(new RegExp(`/dashboard\\?tab=${tab}$`));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(0);
        expect(pageErrors).toEqual([]);
      });
    }
  });
}
