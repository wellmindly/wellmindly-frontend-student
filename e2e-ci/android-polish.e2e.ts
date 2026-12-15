import { test, expect, settle } from "./fixtures";
import type { Page } from "@playwright/test";

/* ============================================================================
   Android polish, on a 360 x 800 touch phone.

     - Android's system font size scales every text size in the WebView
       (textZoom). At 1.3x nothing may run off the screen, and a helpline card
       keeps its labels inside the card.
     - Touch feedback: with the tap highlight off, a tappable that has no press
       style of its own dims while pressed (relative to its own opacity); one
       that has its own keeps it.
     - Losing the connection says so, points to the helplines, and clears when
       the connection is back.
   ========================================================================= */

const now = new Date().toISOString();

// WebView textZoom: every computed font size and line height x1.3, spacing
// untouched; applied again to anything rendered later.
async function textZoom(page: Page, scale = 1.3) {
  await page.evaluate((S) => {
    const done = new WeakSet<Element>();
    const apply = () => {
      const els = [...document.querySelectorAll<HTMLElement>("body *")].filter((e) => !done.has(e));
      const sizes = els.map((e) => { const c = getComputedStyle(e); return [parseFloat(c.fontSize), c.lineHeight] as const; });
      els.forEach((e, i) => {
        done.add(e);
        const [fs, lh] = sizes[i];
        e.style.setProperty("font-size", `${fs * S}px`, "important");
        if (lh.endsWith("px")) e.style.setProperty("line-height", `${parseFloat(lh) * S}px`, "important");
      });
    };
    apply();
    new MutationObserver(apply).observe(document.body, { childList: true, subtree: true });
  }, scale);
  await page.waitForTimeout(300);
}

const pageOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test.describe("Android phone", () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

  test.beforeEach(({ api }) => {
    api
      .json("GET", "/talk/profile", { talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true })
      .json("GET", "/talk/rooms", [{ id: "room-1", name: "General", description: "Anything." }])
      .json("GET", "/v1/students/sessions/me", { success: true, data: [], meta: { serverTime: now } });
  });

  test("system font size 1.3x: helpline cards keep their labels inside", async ({ page }) => {
    await page.goto("/crisis");
    await settle(page);
    await textZoom(page);
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    const call = page.getByRole("link", { name: /^Call / }).first();
    await expect(call).toBeVisible();
    const spill = await call.evaluate((a) => {
      let card: HTMLElement | null = a as HTMLElement;
      while (card && !card.className.includes("rounded-[2rem]")) card = card.parentElement;
      if (!card) return ["no card"];
      const box = card.getBoundingClientRect();
      return [...card.querySelectorAll<HTMLElement>("*")]
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > box.right + 1 || r.left < box.left - 1); })
        .map((e) => (e.textContent || e.tagName).trim().slice(0, 30));
    });
    expect(spill).toEqual([]);
  });

  for (const tab of ["overview", "discover", "talkmindly", "sessionbooking", "profile"]) {
    test(`system font size 1.3x: dashboard ${tab} does not scroll sideways`, async ({ page, signIn }) => {
      await signIn();
      await page.goto(`/dashboard?tab=${tab}`);
      await settle(page);
      await textZoom(page);
      expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });
  }

  // How opaque an element looks: its own opacity times any filter: opacity().
  const pressedAlpha = async (page: Page, el: import("@playwright/test").Locator) => {
    await el.scrollIntoViewIfNeeded();
    const box = (await el.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    const alpha = await el.evaluate((e) => {
      const c = getComputedStyle(e);
      const f = /opacity\(([\d.]+)\)/.exec(c.filter);
      return parseFloat(c.opacity) * (f ? parseFloat(f[1]) : 1);
    });
    await page.mouse.up();
    return Math.round(alpha * 100) / 100;
  };

  test("a tappable without its own press style dims while pressed; one with its own does not", async ({ page }) => {
    await page.goto("/crisis");
    await settle(page);
    expect(await pressedAlpha(page, page.getByRole("link", { name: "Website" }).first())).toBe(0.7);
    expect(await pressedAlpha(page, page.getByRole("link", { name: /^Call / }).first())).toBe(1);
  });

  test("the press dim is relative: an already faded tappable gets dimmer, never brighter", async ({ page }) => {
    await page.goto("/crisis");
    await settle(page);
    // A faded link styled by a plain class, as a utility would be.
    await page.evaluate(() => {
      const style = document.createElement("style");
      style.textContent = ".ci-faded { opacity: 0.5; }";
      document.head.appendChild(style);
      const a = document.createElement("a");
      a.href = "#";
      a.className = "ci-faded";
      a.textContent = "Faded link";
      a.style.display = "inline-block";
      a.style.padding = "12px";
      document.querySelector("main")!.prepend(a);
    });
    expect(await pressedAlpha(page, page.getByRole("link", { name: "Faded link" }))).toBe(0.35);
  });

  test("offline: one notice that points to the helplines, gone when the connection is back", async ({ page, signIn, context }) => {
    await signIn();
    await page.goto("/dashboard");
    await settle(page);
    const notice = page.getByText("You're offline. Some things won't load until you reconnect.");
    await context.setOffline(true);
    await expect(notice).toBeVisible();
    await context.setOffline(false);
    await expect(notice).toBeHidden();
    await expect(page.getByText("You're back online.")).toBeVisible();

    await context.setOffline(true);
    await expect(notice).toBeVisible();
    const helplines = page.getByRole("button", { name: "Helplines" });
    // 44 px once the toast has finished scaling in.
    await expect.poll(async () => Math.min((await helplines.boundingBox())!.height, (await helplines.boundingBox())!.width)).toBeGreaterThanOrEqual(44);
    await helplines.click();
    await expect(page).toHaveURL(/\/crisis$/);
    await expect(page.getByRole("link", { name: /^Call / }).first()).toBeVisible();
    await context.setOffline(false);
  });
});
