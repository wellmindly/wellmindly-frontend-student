import { test, expect, expectSheetAtRest } from "./fixtures";
import type { Page } from "@playwright/test";

/* ============================================================================
   iOS parity at iPhone sizes. Chromium cannot fake env(safe-area-inset-*), but
   the app reads `max(env(...), var(--safe-area-inset-*))` (index.css), the same
   variables Capacitor's SystemBars injects, so setting them here reproduces a
   notched iPhone: 59 px status bar / Dynamic Island, 34 px home indicator, and
   in landscape 59 px on each side for the cutout.

   - Nothing a student taps sits under the status bar at the top of a screen,
     under the home indicator at the end of a screen or on a fixed bar, or under
     the cutout in landscape.
   - Signing in replaces /login in history, so back from Home (browser, Android,
     an iOS edge swipe) does not land on the sign-in page.
   ========================================================================= */

const NOW = new Date().toISOString();

async function notchedPhone(page: Page, insets: { top?: number; bottom?: number; left?: number; right?: number }) {
  await page.context().addInitScript((i) => {
    const set = () => {
      const s = document.documentElement.style;
      for (const [k, v] of Object.entries(i)) s.setProperty(`--safe-area-inset-${k}`, `${v}px`);
    };
    if (document.documentElement) set();
    else document.addEventListener("DOMContentLoaded", set);
    // Consent already given, so the cookie bar is not part of the measurement.
    const now = new Date().toISOString();
    localStorage.setItem("wellmindly_cookie_consent_v1", JSON.stringify({
      version: 1, timestamp: now, updatedAt: now, decision: "rejected_all",
      categories: { strictly_necessary: true, analytics: false, marketing: false },
    }));
  }, insets);
}

/** Interactive elements inside the unsafe bands, at the top and at the end of the page. */
async function unsafe(page: Page, i: { top: number; bottom: number; left: number; right: number }) {
  const probe = () =>
    page.evaluate((ins) => {
      const vw = innerWidth;
      const vh = innerHeight;
      const atTop = scrollY === 0;
      const atEnd = Math.ceil(scrollY + vh) >= document.documentElement.scrollHeight - 1;
      const pinned = (el: Element) => {
        for (let e: Element | null = el; e; e = e.parentElement) {
          const p = getComputedStyle(e).position;
          if (p === "fixed" || p === "sticky") return true;
        }
        return false;
      };
      const out: string[] = [];
      document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=switch], [role=tab], [role=radio]").forEach((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (r.width < 2 || r.height < 2 || cs.visibility === "hidden" || r.bottom <= 0 || r.top >= vh) return;
        const fixed = pinned(el);
        const name = ((el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.tagName) + "").trim().replace(/\s+/g, " ").slice(0, 30);
        if (atTop && r.top < ins.top) out.push(`under the status bar: "${name}" top ${Math.round(r.top)}`);
        if ((fixed || atEnd) && r.bottom > vh - ins.bottom) out.push(`under the home indicator: "${name}" bottom ${Math.round(r.bottom)}/${vh}`);
        if (r.left < ins.left - 0.5 || r.right > vw - ins.right + 0.5) out.push(`under the cutout: "${name}" ${Math.round(r.left)}-${Math.round(r.right)}/${vw}`);
      });
      return out;
    }, i);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(400);
  const top = await probe();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(300);
  const end = await probe();
  await page.evaluate(() => scrollTo(0, 0));
  return [...new Set([...top, ...end])];
}

const PORTRAIT = { top: 59, bottom: 34, left: 0, right: 0 };
const LANDSCAPE = { top: 0, bottom: 21, left: 59, right: 59 };

test.describe("iPhone 15 portrait, notch and home indicator", () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test.beforeEach(async ({ page, api }) => {
    await notchedPhone(page, PORTRAIT);
    api
      .down("GET", "/students/hotlines")
      .json("GET", "/talk/profile", { talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true })
      .json("GET", "/talk/rooms", [{ id: "room-1", name: "Exam stress", description: "Deadlines and results." }])
      .json("GET", "/v1/students/sessions/me", { success: true, data: [], meta: { serverTime: NOW } })
      .json("GET", "/v1/students/counselors", { success: true, data: [] });
  });

  for (const path of ["/", "/login", "/crisis", "/about"]) {
    test(`${path}: clear of the status bar and home indicator`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("main, [role=main]").first()).toBeVisible();
      expect(await unsafe(page, PORTRAIT)).toEqual([]);
    });
  }

  for (const tab of ["overview", "discover", "talkmindly", "sessionbooking", "profile"]) {
    test(`dashboard ${tab}: clear of the status bar and home indicator`, async ({ page, signIn }) => {
      await signIn();
      await page.goto(`/dashboard?tab=${tab}`);
      await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
      expect(await unsafe(page, PORTRAIT)).toEqual([]);
    });
  }

  test("a quiz's first question (no Back / Next bar) ends above the home indicator", async ({ page, signIn }) => {
    await signIn();
    await page.goto("/dashboard?tab=discover");
    await page.getByRole("button", { name: /Personality profile/ }).first().click();
    await expect(page.locator('[aria-label^="Question 1 of"]')).toBeVisible();
    // The answers scroll inside the quiz panel: check its end, not the page's.
    const last = page.locator('[aria-label^="Question 1 of"] button').last();
    await last.scrollIntoViewIfNeeded();
    await page.locator('[aria-label^="Question 1 of"]').evaluate((el) => {
      let p: HTMLElement | null = el.parentElement;
      while (p && getComputedStyle(p).overflowY !== "auto") p = p.parentElement;
      if (p) p.scrollTop = p.scrollHeight;
    });
    const box = (await last.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(852 - PORTRAIT.bottom);
    expect(await unsafe(page, PORTRAIT)).toEqual([]);
  });

  test("the leave-quiz sheet and the menu drawer clear both bands", async ({ page, signIn }) => {
    await signIn();
    await page.goto("/dashboard?tab=discover");
    await page.getByRole("button", { name: /Personality profile/ }).first().click();
    await page.locator('[aria-label^="Question 1 of"] button').first().click();
    await expect(page.locator('[aria-label^="Question 2 of"]')).toBeVisible();
    await page.getByRole("button", { name: "Close test" }).click();
    await expect(page.getByRole("dialog")).toContainText("Leave this quiz?");
    // Measure the sheet where it rests, not mid-slide.
    await expectSheetAtRest(page.getByRole("dialog"));
    expect(await unsafe(page, PORTRAIT)).toEqual([]);
    await page.getByRole("button", { name: "Leave" }).click();

    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open menu" }).click();
    const drawer = page.getByRole("complementary", { name: "Menu" });
    await expect(drawer).toBeVisible();
    await expect.poll(async () => Math.round((await drawer.boundingBox())?.x ?? -1)).toBe(0);
    expect(await unsafe(page, PORTRAIT)).toEqual([]);
  });
});

test.describe("iPhone 15 landscape, side cutout", () => {
  test.use({ viewport: { width: 852, height: 393 }, hasTouch: true, isMobile: true });

  test.beforeEach(async ({ page, api }) => {
    await notchedPhone(page, LANDSCAPE);
    api.down("GET", "/students/hotlines");
  });

  test("/crisis keeps its helplines clear of the cutout", async ({ page }) => {
    await page.goto("/crisis");
    await expect(page.locator('a[href^="tel:"]').first()).toBeVisible();
    expect(await unsafe(page, LANDSCAPE)).toEqual([]);
  });

  for (const tab of ["overview", "discover", "profile"]) {
    test(`dashboard ${tab} keeps clear of the cutout`, async ({ page, signIn }) => {
      await signIn();
      await page.goto(`/dashboard?tab=${tab}`);
      await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
      expect(await unsafe(page, LANDSCAPE)).toEqual([]);
    });
  }
});

test.describe("signing in leaves no /login entry behind", () => {
  test.use({ viewport: { width: 393, height: 852 } });

  test("back from Home after signing in does not return to the sign-in page", async ({ page, api, signIn: _unused }) => {
    void _unused;
    api.json("POST", "/auth/login", {
      token: (() => {
        const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
        return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "ci-student", role: "STUDENT", exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;
      })(),
      user: { id: "ci-student", email: "student@example.test", firstName: "Casey", lastName: "Student", role: "STUDENT" },
    });
    await page.goto("/about");
    await page.goto("/login");
    await page.getByLabel(/Email/).fill("student@example.test");
    await page.getByLabel(/^Password/).fill("a-long-test-password");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page).toHaveTitle(/^Home /);

    await page.evaluate(() => history.back());
    await expect(page).toHaveURL(/\/about$/);
  });
});
