import { test, expect } from "./fixtures";
import type { Page, Route } from "@playwright/test";

/* ============================================================================
   Phone polish (S-27), against the mocked API, at 360 and 390 px with touch:
   Home does not jump when the Next session card loads, TalkMindly loads with
   skeletons, custom tappables show a pressed state (dimmed instead of scaled
   with reduced motion), and the sign-in screen's small links, reveal button
   and placeholders fit a phone.
   ========================================================================= */

const MIN = 60_000;
const MIN_TARGET = 44 - 0.01;
const VIEWPORTS = [
  { name: "360", width: 360, height: 780 },
  { name: "390", width: 390, height: 844 },
];

const upcoming = () => ({
  id: "s1",
  status: "CONFIRMED",
  startTime: new Date(Date.now() + 26 * 60 * MIN).toISOString(),
  endTime: new Date(Date.now() + 27 * 60 * MIN).toISOString(),
  meetingLink: "https://meet.jit.si/wellmindly-ci-room",
  counselor: { user: { firstName: "Asha", lastName: "Rao" } },
});

const slow = (body: unknown, ms = 1500) => async (route: Route) => {
  await new Promise((r) => setTimeout(r, ms));
  await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }).catch(() => {});
};

/** Cumulative layout shift since the page started, from a buffered observer. */
async function trackShifts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) w.__cls += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}
const shifts = (page: Page) => page.evaluate(() => (window as unknown as { __cls: number }).__cls);
const hint = (page: Page, value: boolean) =>
  page.addInitScript((v) => localStorage.setItem("wm_next_session_hint", JSON.stringify({ u: "ci-student", v })), value);

for (const vp of VIEWPORTS) {
  test.describe(`phone polish at ${vp.name}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height }, hasTouch: true, isMobile: true });

    test("Home holds the Next session card's space while it loads", async ({ api, page, signIn, pageErrors }) => {
      await signIn();
      await trackShifts(page);
      await hint(page, true);
      api.on("GET", "/v1/students/sessions/me", slow({ success: true, data: [upcoming()] }));
      await page.goto("/dashboard");
      await expect(page.getByTestId("next-session-skeleton")).toBeVisible();
      const card = page.getByRole("button", { name: /next session/i });
      await expect(card).toBeVisible({ timeout: 5000 });
      await expect(page.getByTestId("next-session-skeleton")).toHaveCount(0);
      expect(await shifts(page)).toBeLessThan(0.01);
      expect(pageErrors).toEqual([]);
    });

    test("Home with no session reserves nothing, so nothing moves", async ({ api, page, signIn }) => {
      await signIn();
      await trackShifts(page);
      await hint(page, false);
      let answered = false;
      api.on("GET", "/v1/students/sessions/me", async (route) => {
        await slow({ success: true, data: [] })(route);
        answered = true;
      });
      await page.goto("/dashboard");
      await expect(page.getByTestId("next-session-skeleton")).toHaveCount(0);
      await expect.poll(() => answered, { timeout: 5000 }).toBe(true);
      await page.waitForTimeout(300);
      await expect(page.getByRole("button", { name: /next session/i })).toHaveCount(0);
      expect(await shifts(page)).toBeLessThan(0.01);
    });

    test("TalkMindly loads with skeletons, not a spinner", async ({ api, page, signIn }) => {
      await signIn();
      api
        .on("GET", "/talk/profile", slow({ talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true }, 800))
        .on("GET", "/talk/rooms", slow([{ id: "room-1", name: "Exam stress", description: "Deadlines and results." }], 1500));
      await page.goto("/dashboard?tab=talkmindly");
      await expect(page.getByTestId("talk-tab-skeleton")).toBeVisible();
      await expect(page.getByTestId("talk-rooms-skeleton")).toBeVisible();
      expect(await page.locator("main .animate-spin").count()).toBe(0);
      await expect(page.getByRole("button", { name: /Exam stress/ })).toBeVisible({ timeout: 5000 });
      await expect(page.getByTestId("talk-rooms-skeleton")).toHaveCount(0);
    });

    test("a room row shows a pressed state", async ({ api, page, signIn }) => {
      await signIn();
      api
        .json("GET", "/talk/profile", { talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true })
        .json("GET", "/talk/rooms", [{ id: "room-1", name: "Exam stress", description: "Deadlines and results." }]);
      await page.goto("/dashboard?tab=talkmindly");
      const row = page.getByRole("button", { name: /Exam stress/ });
      const box = (await row.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect.poll(() => row.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^matrix\(0\.97/);
      await page.mouse.up();
    });

    test("with reduced motion the pressed state dims instead of scaling", async ({ api, page, signIn }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await signIn();
      api
        .json("GET", "/talk/profile", { talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true })
        .json("GET", "/talk/rooms", [{ id: "room-1", name: "Exam stress", description: "Deadlines and results." }]);
      await page.goto("/dashboard?tab=talkmindly");
      const row = page.getByRole("button", { name: /Exam stress/ });
      const box = (await row.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect.poll(() => row.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.8");
      expect(await row.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
      await page.mouse.up();
    });

    test("sign-in: 44 px links and reveal button, placeholders that fit", async ({ page, pageErrors }) => {
      await page.goto("/login");
      for (const target of [
        page.getByRole("button", { name: "Show password" }),
        page.getByRole("button", { name: /Forgot password\?/ }),
        page.getByRole("button", { name: /Don't have an account\? Sign Up/ }),
      ]) {
        const box = (await target.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET);
        expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET);
      }
      for (const field of [page.getByPlaceholder("you@yourcollege.edu"), page.getByPlaceholder("Password", { exact: true })]) {
        // Placeholder text width (in the field's own font) against the room the field gives it.
        const fits = await field.evaluate((el: HTMLInputElement) => {
          const cs = getComputedStyle(el);
          const ctx = document.createElement("canvas").getContext("2d")!;
          ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const px = (v: string) => parseFloat(v) || 0;
          const room =
            el.getBoundingClientRect().width -
            px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth);
          return { text: ctx.measureText(el.placeholder).width, room };
        });
        expect(fits.text).toBeLessThanOrEqual(fits.room);
      }
      expect(pageErrors).toEqual([]);
    });
  });
}
