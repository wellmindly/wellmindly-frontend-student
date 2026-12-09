import { test as base, expect } from "./fixtures";

/* ============================================================================
   The cookie consent bar must not cover the primary action on the sign-in
   pages on the smallest phone still in use (first-generation iPhone SE,
   320x568). Unlike every other spec, these tests leave the bar up, so the
   auto "choose Essentials" fixture is switched off here.
   ========================================================================= */

const test = base.extend<{ dismissCookieBanner: void }>({
  dismissCookieBanner: [async ({}, use) => { await use(); }, { auto: true }],
});

test.use({ viewport: { width: 320, height: 568 } });

const CONSENT_KEY = "wellmindly_cookie_consent_v1";

/**
 * Wait until the layout has stopped moving: web fonts loaded (the self-hosted
 * fonts swap in late and re-wrap text, which moves the bar and the button) and
 * the bar's and the button's boxes identical on 5 consecutive animation frames.
 * Measuring earlier raced the font swap and failed about 1 run in 15.
 */
async function waitForStableLayout(page: import("@playwright/test").Page, button: string) {
  await page.getByRole("button", { name: button, exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.evaluate(
    (name) =>
      new Promise<void>((resolve, reject) => {
        const bar = document.querySelector('[aria-label="Cookie and Privacy Consent"]');
        const btn = [...document.querySelectorAll("button")].find((b) => (b.textContent?.trim() === name || b.getAttribute("aria-label") === name));
        if (!bar || !btn) return reject(new Error("bar or button not found"));
        const snap = () =>
          [bar, btn].map((el) => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].join(","); }).join("|");
        let last = snap();
        let same = 0;
        let frames = 0;
        const tick = () => {
          const now = snap();
          same = now === last ? same + 1 : 0;
          last = now;
          if (same >= 5) return resolve();
          if (++frames > 300) return reject(new Error("layout never settled"));
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    button,
  );
}

async function hitsButton(page: import("@playwright/test").Page, name: string, scroll: boolean) {
  const button = page.getByRole("button", { name, exact: true });
  if (scroll) await button.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  const box = await button.boundingBox();
  expect(box).not.toBeNull();
  return button.evaluate((el, [x, y]) => {
    const hit = document.elementFromPoint(x, y);
    return !!hit && el.contains(hit);
  }, [box!.x + box!.width / 2, box!.y + box!.height / 2] as [number, number]);
}

for (const { path, button, scroll } of [
  { path: "/login", button: "Sign In", scroll: false },
  { path: "/register", button: "Send Verification Code", scroll: true },
]) {
  test(`320x568 ${path}: the consent bar does not cover "${button}"`, async ({ page }) => {
    await page.goto(path);
    const bar = page.getByRole("region", { name: "Cookie and Privacy Consent" });
    await expect(bar).toBeVisible();

    // The three choices stay equal, labelled and at least 44px tall.
    for (const name of ["Options", "Essentials", "Accept all"]) {
      const box = await bar.getByRole("button", { name }).boundingBox();
      expect(box!.height, name).toBeGreaterThanOrEqual(44);
      expect(box!.width, name).toBeGreaterThanOrEqual(44);
    }

    await waitForStableLayout(page, button);

    // Nothing was recorded just by showing the bar.
    expect(await page.evaluate((k) => localStorage.getItem(k), CONSENT_KEY)).toBeNull();

    // /login: the button is in view on first load and must already be clear of the bar.
    // /register: its button starts lower, so it is scrolled to the middle of the screen
    // first (the page scrolls; the bar must not stop that).
    expect(await hitsButton(page, button, scroll)).toBe(true);

    // /login: at least 12px between the button and the bar, so a taller font
    // (iOS metrics) cannot make them touch. The bar also stays inside the viewport.
    const barBox = (await bar.boundingBox())!;
    expect(barBox.x).toBeGreaterThanOrEqual(0);
    expect(barBox.x + barBox.width).toBeLessThanOrEqual(320);
    if (!scroll) {
      const btn = (await page.getByRole("button", { name: button, exact: true }).boundingBox())!;
      expect(barBox.y - (btn.y + btn.height)).toBeGreaterThanOrEqual(12);
    }
  });
}
