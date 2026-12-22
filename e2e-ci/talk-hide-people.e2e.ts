import { test, expect } from "./fixtures";
import type { Locator, Request } from "@playwright/test";

/* "Hide notes from this person" (backend #99, POST/GET/DELETE /talk/blocks),
   end to end with the API mocked: hide from a note, their posts leave the room
   at once, then unhide from Hidden people. Every target is 44 px. */

const note = (id: string, nickname: string, isMine = false) => ({
  id, isMine, nickname, avatar: "fox", content: `Note ${id}`, status: "APPROVED", moderationReason: null,
  meTooCount: 0, createdAt: "2026-12-20T10:00:00.000Z", replies: [], reactions: [],
});
/** Cards and sheets animate in (scale and slide), so a box measured mid-way is
 *  smaller than the target at rest. Wait until it has its resting size. */
async function expectTapTarget(target: Locator, { checkWidth = true } = {}): Promise<void> {
  const size = async () => {
    const box = await target.boundingBox();
    if (!box) return 0;
    return checkWidth ? Math.min(box.width, box.height) : box.height;
  };
  await expect.poll(size, { message: "a 44 px target once at rest" }).toBeGreaterThanOrEqual(44);
}

const block = { id: "block-1", nickname: "Calm Fox", avatar: "fox", createdAt: "2026-12-22T10:00:00.000Z" };

for (const vp of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  test(`Talk: hide a person, then unhide them (${vp.width})`, async ({ page, api, signIn, pageErrors }) => {
    await page.setViewportSize(vp);
    let blocks: typeof block[] = [];
    const posted: unknown[] = [];
    api
      .json("GET", "/talk/profile", { talkNickname: "Quiet Bear", talkAvatar: "bear", talkBio: null, talkTermsAccepted: true })
      .json("GET", "/talk/rooms", [{ id: "room-1", name: "Exam stress", description: "Deadlines and results." }])
      .json("GET", "/talk/rooms/room-1/notes", [note("n-fox", "Calm Fox"), note("n-fox2", "Calm Fox"), note("n-owl", "Kind Owl"), note("n-me", "Quiet Bear", true)])
      .on("POST", "/talk/blocks", (route) => {
        posted.push((route.request() as Request).postDataJSON());
        blocks = [block];
        return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ block }) });
      })
      .on("GET", "/talk/blocks", (route) =>
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ blocks }) }))
      .on("DELETE", "/talk/blocks/block-1", (route) => {
        blocks = [];
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ success: true, removed: true }) });
      });
    await signIn();
    await page.goto("/dashboard?tab=talkmindly");
    await page.getByText("Exam stress").click();
    await expect(page.getByText("Note n-fox", { exact: true })).toBeVisible();

    const hide = page.getByRole("button", { name: "Hide notes from this person" });
    await expect(hide).toHaveCount(3); // not on your own note
    await expectTapTarget(hide.first());

    await hide.first().click();
    const confirm = page.getByRole("dialog", { name: "Hide notes from this person?" });
    await expect(confirm).toContainText("You won't see their notes or replies. They won't be told.");
    await confirm.getByRole("button", { name: "Hide" }).click();

    await expect(page.getByText("Note n-fox", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Note n-fox2", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Note n-owl", { exact: true })).toBeVisible();
    await expect(page.getByText("Note n-me", { exact: true })).toBeVisible();
    await expect(page.getByText("You can undo this from Hidden people.", { exact: false })).toBeVisible();
    expect(posted).toEqual([{ noteId: "n-fox" }]);

    // Undo from the room list.
    await page.getByRole("button", { name: "Back to rooms" }).click();
    const open = page.getByRole("button", { name: "Hidden people" });
    // A text link in the header: 44 px tall, as wide as its words.
    await expectTapTarget(open, { checkWidth: false });
    await open.click();
    const sheet = page.getByRole("dialog", { name: "Hidden people" });
    await expect(sheet.getByText("Calm Fox")).toBeVisible();
    const unhide = sheet.getByRole("button", { name: "Unhide Calm Fox" });
    await expectTapTarget(unhide);
    await unhide.click();
    await expect(sheet.getByText("You haven't hidden anyone")).toBeVisible();
    await expect(page.getByText("You'll see their notes and replies again.")).toBeVisible();
    expect(api.calls).toContain("DELETE /talk/blocks/block-1");
    expect(pageErrors).toEqual([]);
  });
}
