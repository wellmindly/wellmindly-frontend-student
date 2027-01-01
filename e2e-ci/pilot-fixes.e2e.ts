import { test, expect, STUDENT } from "./fixtures";

/* Pilot rehearsal fixes, in a real browser against the mocked API:
   - /counselors: after submitting from the bottom of the form on a phone, the
     success message is on screen and has focus;
   - Book: counselor chips show the full display name, fully visible (two
     lines at most, nothing clipped), at phone and desktop widths. */

const counselor = (id: string, name: string) => ({
  id, userId: `u-${id}`, name, credentials: "MA", specializations: [], expertise: [],
  bio: "", avatarUrl: "", averageRating: null, totalReviews: 0,
});

test("/counselors: the success message comes into view and takes focus (375)", async ({ page, api, pageErrors }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  api.json("POST", "/contacts/counselor", { success: true });
  await page.goto("/counselors");
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.getByLabel("Email address").fill("asha@example.com");
  await page.getByLabel(/credentials/i).fill("Licensed counselor");
  await page.getByLabel(/experience summary/i).fill("Five years");
  await page.getByLabel(/why would you like to join/i).fill("Hello");
  await page.getByRole("button", { name: "Submit application" }).click();

  const box = page.locator('[tabindex="-1"]', { hasText: "Application submitted" }).last();
  await expect(box).toBeFocused();
  await expect(box).toBeInViewport({ ratio: 1 });
  expect(pageErrors).toEqual([]);
});

for (const vp of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test(`Book: counselor chips show the full name, unclipped (${vp.width})`, async ({ page, context, api, signIn, pageErrors }) => {
    await page.setViewportSize(vp);
    // Booking (and the counselor row) is for verified university students.
    const student = { ...STUDENT, universityId: "uni-ci", universityVerified: true };
    api
      .json("GET", "/auth/me", { user: student })
      .json("GET", "/v1/students/counselors", {
        success: true,
        data: [counselor("c1", "Dr. Asha Menon"), counselor("c2", "Asha Rao"), counselor("c3", "QA Counselor")],
      })
      .json("GET", "/v1/students/sessions/me", { success: true, data: [] });
    await signIn();
    await context.addInitScript((user) => localStorage.setItem("user", user), JSON.stringify(student));
    await page.goto("/dashboard?tab=sessionbooking");

    const group = page.getByRole("radiogroup", { name: "Counselor" });
    for (const name of ["Dr. Asha Menon", "Asha Rao", "QA Counselor"]) {
      await expect(group.getByRole("radio", { name })).toContainText(name);
    }
    // Every label fits its chip: no line clamped away, nothing cut on the side.
    const clipped = await group.getByRole("radio").evaluateAll((chips) =>
      chips.some((chip) => {
        const label = chip.lastElementChild as HTMLElement;
        return label.scrollHeight > label.clientHeight + 1 || label.scrollWidth > label.clientWidth + 1;
      }),
    );
    expect(clipped).toBe(false);
    expect(pageErrors).toEqual([]);
  });
}

/* Review blocker on #120: a low day with a booked session must keep the
   next-step card and its Crisis helplines link (desktop Home has no Help pill);
   only the booking button changes, to one that opens My sessions. */
for (const vp of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test(`low day with a session booked: Crisis helplines stays, no booking button (${vp.width})`, async ({ page, api, signIn, pageErrors }) => {
    await page.setViewportSize(vp);
    const start = Date.now() + 3 * 60 * 60_000;
    api
      .json("GET", "/students/me/daily-checkin", { checkin: 2 })
      .json("GET", "/v1/students/counselors", { success: true, data: [] })
      .json("GET", "/v1/students/sessions/me", {
        success: true,
        data: [{
          id: "s1",
          status: "CONFIRMED",
          startTime: new Date(start).toISOString(),
          endTime: new Date(start + 60 * 60_000).toISOString(),
          meetingLink: "https://meet.jit.si/wellmindly-ci-room",
          counselor: { user: { firstName: "Asha", lastName: "Rao" } },
        }],
      });
    await signIn();
    await page.goto("/dashboard");

    const card = page.locator("section", { has: page.getByRole("heading", { name: "Want to talk it through?" }) });
    await expect(card.getByRole("button", { name: "See your session" })).toBeVisible();
    await expect(card.getByRole("link", { name: "Crisis helplines" })).toHaveAttribute("href", "/crisis");
    await expect(page.getByRole("button", { name: "Book a session" })).toHaveCount(0);

    await card.getByRole("button", { name: "See your session" }).click();
    await expect(page.getByRole("tab", { name: /my sessions/i })).toHaveAttribute("aria-selected", "true");
    expect(pageErrors).toEqual([]);
  });
}
