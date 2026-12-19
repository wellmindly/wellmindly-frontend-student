import { test, expect } from "./fixtures";

/* Profile > Help > Contact support: a mailto row to the support inbox, a full
   44 px tap target at phone and desktop widths. */
for (const vp of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test(`Profile: Contact support is a 44 px mailto row (${vp.width})`, async ({ page, signIn, pageErrors }) => {
    await page.setViewportSize(vp);
    await signIn();
    await page.goto("/dashboard?tab=profile");
    const row = page.getByRole("link", { name: /Contact support/ });
    await expect(row).toHaveAttribute("href", "mailto:Info@wellmindly.com");
    await row.scrollIntoViewIfNeeded();
    const box = (await row.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(pageErrors).toEqual([]);
  });
}
