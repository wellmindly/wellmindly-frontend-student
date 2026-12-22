import type { Page } from "@playwright/test";
import { test, expect, expectSheetAtRest } from "./fixtures";

/* ============================================================================
   Crisis safety. If any of these break, a student in distress can lose the way
   to help, so they gate every PR.
   ========================================================================= */

const VIEWPORTS = [
  { name: "375", width: 375, height: 812 },
  { name: "1440", width: 1440, height: 900 },
];

test.describe("/crisis works without the API", () => {
  const failures: [string, (api: import("./fixtures").ApiMock) => void][] = [
    ["server error", (api) => api.json("GET", "/students/hotlines", { error: "boom" }, 500)],
    ["connection refused", (api) => api.down("GET", "/students/hotlines")],
    ["empty list", (api) => api.json("GET", "/students/hotlines", { hotlines: [] })],
  ];

  for (const [name, arrange] of failures) {
    test(`renders callable helplines from the bundled list (${name})`, async ({ page, api, pageErrors }) => {
      arrange(api);
      await page.goto("/crisis");

      await expect(page.getByRole("heading", { level: 1, name: "Get help now" })).toBeVisible();
      // The device is in the US (see playwright.ci.config.ts), so the bundled 988 entry is listed.
      const tel = page.locator('a[href^="tel:"]');
      await expect(tel.first()).toBeVisible();
      await expect(page.locator('a[href="tel:988"]').first()).toBeVisible();
      await expect(page.getByRole("heading", { name: "988 Suicide & Crisis Lifeline" })).toBeVisible();
      expect(pageErrors).toEqual([]);
    });
  }

  for (const vp of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
    test(`/crisis: "Try the full list again" and the footer About link are 44 px targets (${vp.width})`, async ({ page, context, api }) => {
      // Consent already given (essentials only), so the cookie bar never
      // appears and cannot sit over the point being probed.
      await context.addInitScript((key) => {
        const now = new Date().toISOString();
        localStorage.setItem(key, JSON.stringify({
          version: 1, timestamp: now, updatedAt: now, decision: "rejected_all",
          categories: { strictly_necessary: true, analytics: false, marketing: false },
        }));
      }, "wellmindly_cookie_consent_v1");
      await page.setViewportSize(vp);
      api.down("GET", "/students/hotlines");
      await page.goto("/crisis");
      await expect(page.getByRole("region", { name: "Cookie and Privacy Consent" })).toHaveCount(0);

      // The retry stays inline in its sentence (helplines below do not move),
      // and its touch area is 44 px tall: probe 21 px above and below centre.
      // Probe only once it sits mid-screen and has stopped moving (fonts in,
      // enter animations done): same box on 5 animation frames in a row.
      const retry = page.getByRole("button", { name: "Try the full list again" });
      await retry.waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await retry.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
      await retry.evaluate(
        (el) =>
          new Promise<void>((resolve, reject) => {
            const snap = () => { const r = el.getBoundingClientRect(); return `${r.x},${r.y},${r.width},${r.height}`; };
            let last = snap();
            let same = 0;
            let frames = 0;
            const tick = () => {
              const now = snap();
              same = now === last ? same + 1 : 0;
              last = now;
              if (same >= 5) return resolve();
              if (++frames > 300) return reject(new Error("the button kept moving"));
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
      );
      const box = (await retry.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      const hits = await retry.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        return [y - 21, y, y + 21].map((py) => el.contains(document.elementFromPoint(x, py)));
      });
      expect(hits).toEqual([true, true, true]);

      const about = page.getByRole("navigation", { name: "Footer company links" }).getByRole("link", { name: "About" });
      const aboutBox = (await about.boundingBox())!;
      expect(aboutBox.width).toBeGreaterThanOrEqual(44);
      expect(aboutBox.height).toBeGreaterThanOrEqual(44);
    });
  }

  test("uses the live list when the API answers", async ({ page, api }) => {
    api.json("GET", "/students/hotlines", {
      hotlines: [
        {
          id: "ci-1",
          name: "CI Test Lifeline",
          description: "Fixture entry.",
          phone: "988",
          website: "",
          category: "Crisis & Suicide Support",
          country: "United States",
        },
      ],
    });
    await page.goto("/crisis");
    await expect(page.getByText("CI Test Lifeline")).toBeVisible();
    await expect(page.locator('a[href="tel:988"]').first()).toBeVisible();
  });
});

test.describe("blocked storage (Safari private mode, blocked site data)", () => {
  // Reading window.localStorage / sessionStorage throws, as it does when storage is blocked.
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => {
      for (const name of ["localStorage", "sessionStorage"]) {
        Object.defineProperty(window, name, {
          configurable: true,
          get() {
            throw new DOMException("The operation is insecure.", "SecurityError");
          },
        });
      }
    });
  });

  test("/crisis still renders callable helplines", async ({ page, api, pageErrors }) => {
    api.down("GET", "/students/hotlines");
    await page.goto("/crisis");
    await expect(page.getByRole("heading", { level: 1, name: "Get help now" })).toBeVisible();
    await expect(page.locator('a[href="tel:988"]').first()).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  for (const path of ["/", "/login", "/dashboard"]) {
    test(`${path} renders signed out, with the way to helplines`, async ({ page, pageErrors }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expect(page.locator('a[href="/crisis"]:visible, button:has-text("View helplines"):visible').first()).toBeVisible();
      expect(pageErrors).toEqual([]);
    });
  }
});

test.describe("crisis strip and Help link are always reachable", () => {
  for (const vp of VIEWPORTS) {
    test.describe(`at ${vp.name}`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });

      test("landing page /", async ({ page }) => {
        await page.goto("/");
        await expect(page.getByText("Need help right now?").first()).toBeVisible();
        // A link here, not a button: home.html shows the strip before the app starts.
        const strip = page.getByRole("link", { name: /View helplines/ }).first();
        await expect(strip).toBeVisible();
        await expect(strip).toHaveAttribute("href", "/crisis");
        await expect(page.locator('a[href="/crisis"]:visible').first()).toBeVisible();
        await strip.click();
        await expect(page).toHaveURL(/\/crisis$/);
        await expect(page.getByRole("heading", { level: 1, name: "Get help now" })).toBeVisible();
      });

      test("dashboard /dashboard", async ({ page, signIn, pageErrors }) => {
        await signIn();
        await page.goto("/dashboard");
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        // Phones swap the strip for a compact Help link in the header; wider screens keep the strip.
        const strip = page.getByRole("button", { name: /View helplines/ }).filter({ visible: true });
        const help = page.getByRole("link", { name: "Help: crisis helplines" }).filter({ visible: true });
        await expect(strip.or(help).first()).toBeVisible();

        if (await help.count()) {
          await help.first().click();
        } else {
          await strip.first().click();
        }
        await expect(page).toHaveURL(/\/crisis$/);
        await expect(page.getByRole("heading", { level: 1, name: "Get help now" })).toBeVisible();
        expect(pageErrors).toEqual([]);
      });

      test("sign-in page /login", async ({ page }) => {
        await page.goto("/login");
        await expect(page.locator('a[href="/crisis"]:visible, button:has-text("View helplines"):visible').first()).toBeVisible();
      });
    });
  }
});

test.describe("sign-in on a short phone (iPhone SE 375x667)", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  for (const path of ["/login", "/register"]) {
    test(`${path}: the primary button is not under the cookie bar on first load`, async ({ page }) => {
      await page.goto(path);
      // No locator calls before the measurement: the auto fixture clicks
      // "Essentials" as soon as a locator action sees the banner, which would hide it.
      await page.waitForFunction(() =>
        !!document.querySelector('[aria-label="Cookie and Privacy Consent"]') && !!document.querySelector("main button[type=submit]"),
      );
      await page.waitForTimeout(800); // let the card's entrance animation settle
      const m = await page.evaluate(() => {
        const el = document.querySelector("main button[type=submit]") as HTMLElement;
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return {
          covered: !(hit && el.contains(hit)),
          strip: /View helplines/.test(document.body.innerText),
          cookie: !!document.querySelector('[aria-label="Cookie and Privacy Consent"]'),
        };
      });
      expect(m.cookie).toBe(true);
      expect(m.strip).toBe(true);
      const covered = m.covered;
      expect(covered).toBe(false);
    });
  }
});

/**
 * Answers the five wellbeing check-in items. Each answer advances on its own, and the last one opens the result.
 *
 * Each click goes to the answer inside that question's own group ("Question N of 5"). The counter moves on as
 * soon as an answer is picked, but the outgoing question stays mounted while it fades out, and the next one only
 * mounts after that (PresenceSwap, mode "wait"). On a loaded WebKit runner the fade's frames can be held for
 * seconds, so the outgoing question is still fully visible and "stable"; an unscoped click on a same-named answer
 * landed on it, and TestView ignores a tap on the question that is leaving, so the quiz never moved on.
 */
async function answerWellbeingCheckin(page: Page, answers: string[]) {
  await page.goto("/dashboard?tab=phq9");
  await expect(page.getByText("Little interest or pleasure in doing things?")).toBeVisible();
  for (const [i, answer] of answers.entries()) {
    const question = page.getByRole("group", { name: `Question ${i + 1} of ${answers.length}`, exact: true });
    // Fails here, with the question's name, if the previous answer did not move the quiz on.
    await expect(question).toBeVisible();
    await question.getByRole("button", { name: answer, exact: true }).click();
  }
  // No "See results" tap: the result opens by itself after the last answer.
}

test.describe("wellbeing check-in support floor", () => {
  test("a hopeless-item answer of 'Nearly every day' shows support and a /crisis link", async ({
    page,
    signIn,
    pageErrors,
  }) => {
    await signIn();
    // Item 2 is "Feeling down, depressed or hopeless"; everything else is "Not at all",
    // so the total alone would read as steady and only the item-level floor can fire.
    await answerWellbeingCheckin(page, ["Not at all", "Nearly every day", "Not at all", "Not at all", "Not at all"]);

    const support = page.getByTestId("support-notice");
    await expect(support).toBeVisible();
    await expect(support.getByRole("link", { name: /free helplines are here/i })).toHaveAttribute("href", "/crisis");
    await expect(page.getByText(/steady couple of weeks/i)).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  });

  test("an all-'Not at all' result shows no support block", async ({ page, signIn }) => {
    await signIn();
    await answerWellbeingCheckin(page, Array(5).fill("Not at all"));
    await expect(page.getByRole("button", { name: "Take again" })).toBeVisible();
    await expect(page.getByTestId("support-notice")).toHaveCount(0);
  });
});

test.describe("AI Bot (WriteMindly)", () => {
  test("a crisis reply shows the helpline card under the bot's answer", async ({ page, api, signIn }) => {
    api
      .json("GET", "/chat/session/:id", {})
      .on("POST", "/chat/message", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ response: "I am here with you.", crisis: true, crisisUrl: "/crisis", remainingPercent: 90 }),
        }),
      );
    await signIn();
    await page.addInitScript(() => localStorage.setItem("writemindlyAiConsent.v1", "granted"));
    await page.goto("/dashboard?tab=writemindly");

    const box = page.getByRole("textbox").first();
    await box.fill("I do not want to be here anymore");
    await box.press("Enter");

    await expect(page.getByText("I am here with you.")).toBeVisible();
    const card = page.getByRole("region", { name: /helpline support/i });
    await expect(card).toBeVisible();
    await expect(card.getByRole("link", { name: "See helplines near you" })).toHaveAttribute("href", "/crisis");
    await expect(card).toContainText("If you are in immediate danger, call your local emergency number.");
  });

  test("an ordinary reply shows no helpline card", async ({ page, api, signIn }) => {
    api.json("POST", "/chat/message", { response: "Tell me more.", crisis: false, remainingPercent: 90 });
    await signIn();
    await page.addInitScript(() => localStorage.setItem("writemindlyAiConsent.v1", "granted"));
    await page.goto("/dashboard?tab=writemindly");

    const box = page.getByRole("textbox").first();
    await box.fill("hello there");
    await box.press("Enter");

    await expect(page.getByText("Tell me more.")).toBeVisible();
    await expect(page.getByRole("region", { name: /helpline support/i })).toHaveCount(0);
  });
});

test.describe("Talk (TalkMindly)", () => {
  const profile = { talkNickname: "Quiet Fox", talkAvatar: "panda", talkBio: null, talkTermsAccepted: true };

  test.beforeEach(async ({ api, signIn }) => {
    api
      .json("GET", "/talk/profile", profile)
      .json("GET", "/talk/rooms", [{ id: "room-1", name: "General", description: "Anything on your mind." }])
      .json("GET", "/talk/rooms/room-1/notes", []);
    await signIn();
  });

  async function writeNote(page: import("@playwright/test").Page) {
    await page.goto("/dashboard?tab=talkmindly");
    await page.getByText("General").first().click();
    await page.getByRole("button", { name: "Write the first note" }).click();
    const note = page.getByRole("textbox", { name: "Your note" });
    await note.fill("I want to end it all");
    // The text must be in the field, not lost to a focus move as the sheet opens.
    await expect(note).toHaveValue("I want to end it all");
    await page.getByRole("button", { name: "Post note" }).click();
  }

  test("a 400 with isCrisis opens the support modal", async ({ page, api }) => {
    api.json(
      "POST",
      "/talk/rooms/room-1/notes",
      { error: "This note cannot be posted.", isCrisis: true, reason: "CI crisis reason text." },
      400,
    );
    await writeNote(page);

    const dialog = page.getByRole("dialog", { name: "Before you go back" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("CI crisis reason text.");
    await expect(dialog.getByRole("button", { name: "See who you can talk to now" })).toBeVisible();
  });

  test("a 400 with isCrisis leaves the support action clickable", async ({ page, api }) => {
    api.json("POST", "/talk/rooms/room-1/notes", { error: "x", isCrisis: true, reason: "CI crisis reason text." }, 400);
    await writeNote(page);
    const dialog = page.getByRole("dialog", { name: "Before you go back" });
    // Clickable once it has finished appearing (on a loaded runner the spring
    // can hold its first frame for seconds). The click keeps the default
    // timeout: WebKit's own stability check can take over 3 s under load even
    // with the dialog at rest, and a blocked click still fails.
    await expectSheetAtRest(dialog);
    await dialog.getByRole("button", { name: "See who you can talk to now" }).click();
    await expect(page).toHaveURL(/\/crisis$/);
  });

  test("a 200 with isCrisis opens the same support modal", async ({ page, api }) => {
    api.json("POST", "/talk/rooms/room-1/notes", { isCrisis: true, message: "CI crisis message text." });
    await writeNote(page);

    const dialog = page.getByRole("dialog", { name: "Before you go back" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("CI crisis message text.");
    await dialog.getByRole("button", { name: "See who you can talk to now" }).click();
    await expect(page).toHaveURL(/\/crisis$/);
  });
});
