import { test, expect } from "./fixtures";

/* C-24 step 3: counselor cards on the landing page show the first three areas
   of expertise and a "+N more" chip. Every chip is the same height, and the
   cards in the carousel line up (same height, Book button on one line). */

const AREAS = [
  { key: "academic_stress", label: "Academic stress" },
  { key: "exam_anxiety", label: "Exam anxiety" },
  { key: "self_harm", label: "Self-harm & suicidal thoughts" },
  { key: "loneliness", label: "Loneliness & homesickness" },
  { key: "sleep", label: "Sleep" },
  { key: "career", label: "Career & direction" },
];

const coach = (i: number, n: number) => {
  const expertise = AREAS.slice(0, n);
  return {
    id: `c${i}`, name: `Counselor ${i}`, firstName: "Counselor", lastName: String(i), role: "Counselor", credentials: "MA",
    expertise, specializations: expertise.map((e) => e.label), specs: expertise.slice(0, 3).map((e) => e.label),
    bio: "Calm, practical sessions.", avatarUrl: "", init: `C${i}`, rating: null, totalReviews: 0,
  };
};

for (const vp of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
  test(`counselor cards: 3 chips + "+N more", one chip height, cards aligned (${vp.width})`, async ({ page, api, pageErrors }) => {
    await page.setViewportSize(vp);
    api.json("GET", "/contacts/coaches", { coaches: [coach(1, 6), coach(2, 1), coach(3, 4), coach(4, 0)] });
    await page.goto("/");
    await page.locator("#coaching-section").scrollIntoViewIfNeeded();
    const lists = page.getByRole("list", { name: "Areas of expertise" });
    await expect(lists).toHaveCount(3);

    await expect(lists.nth(0).getByRole("listitem")).toHaveText(["Academic stress", "Exam anxiety", "Self-harm & suicidal thoughts", "+3 more areas"]);
    await expect(lists.nth(1).getByRole("listitem")).toHaveText(["Academic stress"]);
    await expect(lists.nth(2).getByRole("listitem")).toHaveText(["Academic stress", "Exam anxiety", "Self-harm & suicidal thoughts", "+1 more area"]);

    const heights = await page.locator('[aria-label="Areas of expertise"] li').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(new Set(heights)).toEqual(new Set([24]));
    // No chip spills out of its card.
    const spill = await page.locator('[aria-label="Areas of expertise"]').evaluateAll((uls) =>
      uls.some((ul) => Array.from(ul.children).some((li) => li.getBoundingClientRect().right > ul.getBoundingClientRect().right + 0.5)),
    );
    expect(spill).toBe(false);

    const buttons = page.getByRole("button", { name: /^Book a session with/ });
    await expect(buttons).toHaveCount(4);
    const tops = await buttons.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    expect(pageErrors).toEqual([]);
  });
}
