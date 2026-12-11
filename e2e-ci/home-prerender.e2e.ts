import type { Page } from "@playwright/test";
import { test, expect } from "./fixtures";

/* ============================================================================
   home.html: the landing page prerendered into #root (src/lib/homeHtml.ts).
   CloudFront serves it for "/" (wellmindly-infra, student_edge.tf). vite
   preview serves index.html there, so these tests answer "/" with home.html
   the way CloudFront does. Everything else, the native apps included, keeps
   using index.html with an empty #root.
   ========================================================================= */

const ENTRY = /\/assets\/index-[^/]+\.js$/;
const HERO = 'img[alt="University student smiling in a calm campus setting"]';

/** Serve dist/home.html for "/", as the student_edge CloudFront function does. */
async function homeAtRoot(page: Page) {
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      const response = await route.fetch({ url: new URL("/home.html", route.request().url()).href });
      await route.fulfill({ response });
    },
  );
}

test("before the app starts: hero, crisis strip and links are already on the page", async ({ page }) => {
  // Hold the app back entirely, as on a slow phone before the script arrives.
  await page.route(ENTRY, (route) => route.abort());
  await homeAtRoot(page);
  await page.goto("/");

  await expect(page.locator("[data-prerendered]")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Clearer minds.");
  await expect(page.locator(HERO)).toBeVisible();
  expect(await page.locator(HERO).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(page.getByText("Need help right now?").first()).toBeVisible();

  // The crisis strip is a plain link, so it works without the app.
  const strip = page.getByRole("link", { name: /View helplines/ }).first();
  await expect(strip).toHaveAttribute("href", "/crisis");
  await page.unroute(ENTRY);
  await strip.click();
  await expect(page).toHaveURL(/\/crisis$/);
  await expect(page.getByRole("heading", { level: 1, name: "Get help now" })).toBeVisible();
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("the heading and every crisis link are visible, not faded out", async ({ page }) => {
    await homeAtRoot(page);
    await page.goto("/");
    const opacity = (sel: ReturnType<typeof page.locator>) =>
      sel.evaluate((el) => {
        let o = 1;
        for (let n: Element | null = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
        return o;
      });

    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toBeVisible();
    expect(await opacity(h1)).toBe(1);

    const inPage = page.getByRole("link", { name: /In crisis right now\?/ });
    await inPage.scrollIntoViewIfNeeded();
    await expect(inPage).toBeVisible();
    await expect(inPage).toHaveAttribute("href", "/crisis");
    expect(await opacity(inPage)).toBe(1);

    const strips = page.getByRole("link", { name: /View helplines/ });
    for (let i = 0; i < (await strips.count()); i++) expect(await opacity(strips.nth(i))).toBe(1);
    // No element in the prerendered page starts faded out.
    expect(await page.locator('[style*="opacity:0;transform"]').count()).toBe(0);
  });
});

test("the app still starts if home-boot.js fails to load", async ({ page, pageErrors }) => {
  await page.route("**/home-boot.js", (route) => route.abort());
  await homeAtRoot(page);
  await page.goto("/");
  await expect(page.locator("[data-prerendered]")).toHaveCount(0);
  const good = page.getByRole("button", { name: "Good", exact: true });
  await good.click();
  await expect(good).toHaveClass(/ring-2/);
  expect(pageErrors).toEqual([]);
});

test("the app takes over the prerendered page without errors", async ({ page, pageErrors }) => {
  const consoleErrors: string[] = [];
  page.on("console", (m) => {
    // Fonts and third parties are aborted by the fixtures; only app errors count.
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text());
  });
  await homeAtRoot(page);
  await page.goto("/");

  await expect(page.locator("[data-prerendered]")).toHaveCount(0);
  await expect(page.locator(HERO)).toHaveCount(1);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toContainText("Clearer minds.");
  await expect(h1).toBeVisible();
  // The hero mood picker responds, so the app is live.
  const good = page.getByRole("button", { name: "Good", exact: true });
  await good.click();
  await expect(good).toHaveClass(/ring-2/);
  await expect(page.getByRole("link", { name: /View helplines/ }).first()).toHaveAttribute("href", "/crisis");
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test("a signed-in student goes to the dashboard without a flash of the landing page", async ({ page, signIn }) => {
  await signIn();
  await homeAtRoot(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-has-session", "");
  // Until the app replaces it, the prerendered page is there but hidden.
  const prerendered = page.locator("[data-prerendered]");
  if (await prerendered.count()) {
    expect(await prerendered.evaluate((el) => getComputedStyle(el).visibility)).toBe("hidden");
  }
  await expect(page).toHaveURL(/\/dashboard/);
});

test("index.html (every other route and the native apps) is unchanged", async ({ request }) => {
  for (const path of ["/", "/login", "/index.html"]) {
    const html = await (await request.get(path)).text();
    expect(html, path).toContain('<div id="root"></div>');
    expect(html, path).toMatch(/<script type="module" crossorigin src="\/assets\/index-[^"]+\.js"><\/script>\n\s*<link rel="stylesheet"/);
    expect(html, path).not.toContain("data-prerendered");
    expect(html, path).not.toContain("home-boot.js");
  }
});
