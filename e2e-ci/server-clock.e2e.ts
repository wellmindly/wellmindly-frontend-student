import { test, expect } from "./fixtures";

/* ============================================================================
   Server clock (C-16), against the mocked API. GET /v1/students/sessions/me
   carries meta.serverTime; Join windows follow the server's clock, so a phone
   whose clock is 15 minutes off still opens Join on time. The device clock is
   set with page.clock; nothing reaches a real backend (see fixtures.ts).
   ========================================================================= */

const MIN = 60_000;
/** The server's time: near the real clock, so the fixture's fake JWT (valid 24 h) is unexpired on the skewed device. */
const SERVER = Math.floor(Date.now() / MIN) * MIN + 60 * MIN;
const iso = (ms: number) => new Date(ms).toISOString();

const session = (startMs: number) => ({
  id: "s1",
  status: "CONFIRMED",
  startTime: iso(startMs),
  endTime: iso(startMs + 60 * MIN),
  meetingLink: "https://meet.jit.si/wellmindly-ci-room",
  counselor: { user: { firstName: "Asha", lastName: "Rao" } },
});

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ api, signIn }) => {
  api
    .json("GET", "/v1/students/counselors", { success: true, data: [] })
    .json("GET", "/v1/students/sessions/me", { success: true, data: [] });
  await signIn();
});

test("device 15 min fast: 20 min before the start, Join is not open on Home or in My sessions", async ({ api, page, pageErrors }) => {
  await page.clock.setFixedTime(SERVER + 15 * MIN);
  api.json("GET", "/v1/students/sessions/me", {
    success: true,
    data: [session(SERVER + 20 * MIN)],
    meta: { serverTime: iso(SERVER) },
  });

  await page.goto("/dashboard");
  await expect(page.getByText(/with Asha/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Join" })).toHaveCount(0);

  await page.goto("/dashboard?tab=sessionbooking");
  await expect(page.getByRole("button", { name: /^Join at / })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Join" })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("device 15 min slow: 5 min before the start, Join is open on Home and in My sessions", async ({ api, page, pageErrors }) => {
  await page.clock.setFixedTime(SERVER - 15 * MIN);
  api.json("GET", "/v1/students/sessions/me", {
    success: true,
    data: [session(SERVER + 5 * MIN)],
    meta: { serverTime: iso(SERVER) },
  });

  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Join" })).toHaveAttribute("href", "https://meet.jit.si/wellmindly-ci-room");

  await page.goto("/dashboard?tab=sessionbooking");
  await expect(page.getByRole("link", { name: "Join" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("an older backend without meta keeps the device clock", async ({ api, page, pageErrors }) => {
  await page.clock.setFixedTime(SERVER + 15 * MIN);
  api.json("GET", "/v1/students/sessions/me", { success: true, data: [session(SERVER + 20 * MIN)] });

  await page.goto("/dashboard?tab=sessionbooking");
  // The device thinks the start is 5 minutes away, as before this change.
  await expect(page.getByRole("link", { name: "Join" })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
