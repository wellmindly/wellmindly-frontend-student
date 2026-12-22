import { test as base, expect, type Locator, type Page, type Route } from "@playwright/test";

/* ============================================================================
   Shared fixtures for the CI suite.

   Every request that does not go to the preview origin is intercepted:

     - `/api/...` is answered from the table registered with `api.on(...)`;
       a route nobody registered gets a 404 `{ error }` (the app has to cope).
     - anything else (fonts, analytics, Google sign-in) is aborted.

   So the suite works without network access and can never hit production.
   ========================================================================= */

type Handler = (route: Route) => Promise<void> | void;

export class ApiMock {
  private table = new Map<string, Handler>();
  /** Every API call the page made, as "METHOD /path". */
  readonly calls: string[] = [];

  /** Register a handler for `METHOD /path` (path relative to /api, no query string). */
  on(method: string, path: string, handler: Handler): this {
    this.table.set(`${method.toUpperCase()} ${path}`, handler);
    return this;
  }

  json(method: string, path: string, body: unknown, status = 200): this {
    return this.on(method, path, (route) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }),
    );
  }

  /** Make the API unreachable, as on a dead connection. */
  down(method: string, path: string): this {
    return this.on(method, path, (route) => route.abort("connectionrefused"));
  }

  async handle(route: Route): Promise<void> {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, "");
    const key = `${req.method()} ${path}`;
    this.calls.push(key);
    const handler = this.table.get(key);
    if (handler) return handler(route);
    return route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: "not mocked in CI" }),
    });
  }
}

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** An unsigned, unexpired JWT: the app only reads `exp` from it, the server never sees it. */
function fakeStudentToken(): string {
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "ci-student", role: "STUDENT", exp })}.fake-signature`;
}

export const STUDENT = {
  id: "ci-student",
  email: "student@example.test",
  firstName: "Casey",
  lastName: "Student",
  role: "STUDENT",
  universityId: null,
  universityDomain: null,
  universityVerified: false,
};

interface Fixtures {
  dismissCookieBanner: void;
  api: ApiMock;
  /** Uncaught exceptions thrown in the page. */
  pageErrors: string[];
  /** Sign in as a fake student (localStorage token + user) before the page loads. */
  signIn: () => Promise<void>;
}

export const test = base.extend<Fixtures>({
  // Auto: network isolation must apply to every test, including ones that never
  // register a mock, or an unmocked call would reach the real API.
  api: [async ({ context, baseURL }, use) => {
    const api = new ApiMock();
    const appOrigin = new URL(baseURL!).origin;
    await context.route(
      (url) => url.origin !== appOrigin,
      (route) => {
        if (new URL(route.request().url()).pathname.startsWith("/api/")) return api.handle(route);
        return route.abort("blockedbyclient");
      },
    );
    // Healthy defaults that every signed-in screen asks for.
    api
      .json("GET", "/auth/me", { user: STUDENT })
      .json("GET", "/students/me/results", { timeline: [] })
      .json("GET", "/students/me/daily-checkin", { checkin: null })
      .json("GET", "/students/me/daily-checkins", { checkins: [] })
      .json("GET", "/talk/me/activity", [])
      .json("POST", "/quizzes/submit", { id: "ci-result-1" });
    await use(api);
  }, { auto: true }],

  // Auto: choose "Essentials" whenever the cookie banner appears, so it never
  // covers the page under test. (Not an API mock; it is the real banner.)
  //
  // The banner can also hide itself: on a phone, a running quiz (test mode,
  // `data-test-mode` on <html>) hides it. If that happens while the handler is
  // clicking, the click would wait for the button to show again, which it never
  // does, and every action and expect queued behind the handler would time out
  // (a toHaveTitle then reports the title from before the handler ran). So the
  // handler is done when either the click lands or the banner is gone. A click
  // that fails while the banner is still there still fails the test.
  dismissCookieBanner: [
    async ({ page }, use) => {
      await page.addLocatorHandler(
        page.getByRole("region", { name: "Cookie and Privacy Consent" }).getByRole("button", { name: "Essentials" }),
        async (essentials) => {
          const click = essentials.click();
          try {
            await Promise.race([click, essentials.waitFor({ state: "hidden" })]);
          } finally {
            // Settled already if it won; if the banner hid first, the click is
            // abandoned and its later "test ended" rejection is not a failure.
            click.catch(() => {});
          }
        },
      );
      await use();
    },
    { auto: true },
  ],

  pageErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await use(errors);
  },

  signIn: async ({ context }, use) => {
    await use(async () => {
      await context.addInitScript(
        ([token, user]) => {
          localStorage.setItem("token", token);
          localStorage.setItem("user", user);
        },
        [fakeStudentToken(), JSON.stringify(STUDENT)],
      );
    });
  },
});

export { expect };

/** Waits for the page to settle without relying on network idle (fonts are aborted). */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("domcontentloaded");
  await expect(page.locator("main, [role=main]").first()).toBeVisible();
}

/**
 * Waits until a sheet or dialog has finished its enter animation: fully opaque
 * and at its resting place (no transform left). The sheets animate in with a
 * JS-driven spring, so on a loaded machine (CI, WebKit) a sheet can sit at its
 * start frame for seconds while the page is otherwise responsive. Measuring or
 * clicking before then tests the animation, not the layout. Use it before
 * geometry checks and before an action that has its own short timeout.
 */
export async function expectSheetAtRest(sheet: Locator): Promise<void> {
  await expect
    .poll(
      () =>
        sheet.evaluate((el) => {
          const cs = getComputedStyle(el);
          const atRest = cs.transform === "none" || new DOMMatrixReadOnly(cs.transform).isIdentity;
          return cs.opacity === "1" && atRest;
        }),
      { message: "sheet finished animating in", timeout: 15_000 },
    )
    .toBe(true);
}
