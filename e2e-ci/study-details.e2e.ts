import { test, expect, STUDENT } from "./fixtures";
import type { Page, Request } from "@playwright/test";

/* The optional study-details screen right after an email sign-up, end to end
   with the API mocked, then the same answers in Profile. */

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = () =>
  `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: STUDENT.id, role: "STUDENT", exp: Math.floor(Date.now() / 1000) + 3600 })}.fake`;

async function signUp(page: Page) {
  await page.goto("/register");
  await page.getByLabel("First Name").fill("Casey");
  await page.getByLabel("Last Name").fill("Student");
  await page.getByLabel("Student Email Address").fill(STUDENT.email);
  await page.getByPlaceholder("Password", { exact: true }).fill("a-long-test-password");
  await page.getByRole("button", { name: "Send Verification Code" }).click();
  await page.getByLabel("Verification Code (6-digit OTP)").fill("123456");
  await page.getByRole("button", { name: "Verify and Sign Up" }).click();
}

for (const vp of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test.describe(`study details at ${vp.width}`, () => {
    test.beforeEach(async ({ page, api }) => {
      await page.setViewportSize(vp);
      api
        .json("POST", "/auth/send-otp", { success: true })
        .on("POST", "/auth/register", (route) =>
          route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ token: token(), user: STUDENT }) }));
    });

    test("sign up, answer, Save, land on the dashboard; Profile shows the answers", async ({ page, api, pageErrors }) => {
      let study = { yearOfStudy: null as string | null, faculty: null as string | null };
      const patched: unknown[] = [];
      api
        .on("GET", "/auth/me", (route) =>
          route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { ...STUDENT, ...study } }) }))
        .on("PATCH", "/students/me/study-details", (route) => {
          const body = (route.request() as Request).postDataJSON();
          patched.push(body);
          study = { ...study, ...body };
          return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(study) });
        });

      await signUp(page);
      await expect(page).toHaveURL(/\/welcome\/studies\?next=%2Fdashboard$/);
      await expect(page.getByRole("heading", { level: 1, name: "A bit about your studies" })).toBeVisible();
      await expect(page.getByText("Optional. Your university only ever sees totals for groups of 10 or more students, never anything about you.")).toBeVisible();
      for (const name of ["Save", "Skip for now"]) {
        const box = (await page.getByRole("button", { name }).boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      await page.getByLabel("Year of study").selectOption({ label: "2nd year" });
      await page.getByLabel("Faculty").selectOption({ label: "Engineering and technology" });
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      expect(patched).toEqual([{ yearOfStudy: "SECOND", faculty: "ENGINEERING_TECH" }]);

      await page.goto("/dashboard?tab=profile");
      await expect(page.getByRole("heading", { name: "Your studies" })).toBeVisible();
      await expect(page.getByLabel("Year of study")).toHaveValue("SECOND");
      await expect(page.getByLabel("Faculty")).toHaveValue("ENGINEERING_TECH");
      expect(pageErrors).toEqual([]);
    });

    test("Skip for now stores nothing; an older backend shows neither the screen nor the Profile section", async ({ page, api, pageErrors }) => {
      api.json("GET", "/auth/me", { user: { ...STUDENT, yearOfStudy: null, faculty: null } });
      await signUp(page);
      await page.getByRole("button", { name: "Skip for now" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      expect(api.calls.filter((c) => c.startsWith("PATCH"))).toEqual([]);

      // Older backend: /auth/me has no study keys.
      api.json("GET", "/auth/me", { user: STUDENT });
      const before = api.calls.length;
      await page.goto("/dashboard?tab=profile");
      // The rest of Profile has loaded (Contact support is below where the section would be).
      await expect(page.getByRole("link", { name: /Contact support/ })).toBeVisible();
      // Profile asked and got the older answer (no study keys) before we look.
      await expect.poll(() => api.calls.slice(before).filter((c) => c === "GET /auth/me").length).toBeGreaterThanOrEqual(2);
      await expect(page.getByRole("heading", { name: "Your studies" })).toHaveCount(0);
      expect(pageErrors).toEqual([]);
    });
  });
}
