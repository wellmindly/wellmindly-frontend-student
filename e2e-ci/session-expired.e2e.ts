import { test, expect } from "./fixtures";

/* ============================================================================
   A session the server no longer accepts (expired, suspended, locked out):
   a 401 on an authenticated call signs the student out once and shows sign-in
   with a calm message. A 403 stays an error. /crisis never signs anyone out.
   ========================================================================= */

const MESSAGE = "Your session ended, please sign in again.";

test("a 401 on the dashboard signs out and shows sign-in with the message", async ({ page, api, signIn, pageErrors }) => {
  await signIn();
  api.json("GET", "/students/me/results", { error: "Unauthorized" }, 401);

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?redirect=%2Fdashboard/);
  await expect(page.getByText(MESSAGE)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Welcome back" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("token"))).toBeNull();

  // No loop: the page stays on sign-in and stops calling the API.
  const calls = api.calls.length;
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(/\/login/);
  expect(api.calls.length).toBe(calls);
  expect(pageErrors).toEqual([]);
});

test("a 403 keeps the student signed in", async ({ page, api, signIn }) => {
  await signIn();
  api.json("GET", "/students/me/results", { error: "Forbidden" }, 403);

  await page.goto("/dashboard");
  await expect(page.locator("main").first()).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/dashboard/);
  expect(await page.evaluate(() => localStorage.getItem("token"))).not.toBeNull();
});

test("/crisis shows helplines when the hotlines call returns 401", async ({ page, api, signIn, pageErrors }) => {
  await signIn();
  api.json("GET", "/students/hotlines", { error: "Unauthorized" }, 401);

  await page.goto("/crisis");
  await expect(page.getByRole("heading", { level: 1, name: "Get help now" })).toBeVisible();
  await expect(page.getByText(/We couldn't load the full list/)).toBeVisible();
  await expect(page).toHaveURL(/\/crisis$/);
  await expect(page.getByText(MESSAGE)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("token"))).not.toBeNull();
  expect(pageErrors).toEqual([]);
});
