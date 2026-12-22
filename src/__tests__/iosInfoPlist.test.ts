import { describe, it, expect } from "vitest";
import plist from "../../ios/App/App/Info.plist?raw";

/* "Save Image" in the iOS share sheet (result cards) writes to Photos. Without
   an add-only usage string iOS ends the app at that moment. */
describe("iOS Info.plist", () => {
  it("explains saving to Photos (add-only access)", () => {
    expect(plist).toMatch(
      /<key>NSPhotoLibraryAddUsageDescription<\/key>\s*<string>Lets you save your WellMindly card to your photos\.<\/string>/,
    );
    // The app never reads the library, so it must not ask to.
    expect(plist).not.toContain("<key>NSPhotoLibraryUsageDescription</key>");
  });
});
