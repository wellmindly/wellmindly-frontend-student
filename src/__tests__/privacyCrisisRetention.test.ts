import { describe, it, expect } from "vitest";
import { PRIVACY_POLICY } from "../pages/legal/legalContent";

const text = (id: string) =>
  JSON.stringify(PRIVACY_POLICY.sections.find((s) => s.id === id)?.blocks ?? []);

describe("privacy policy: deleted crisis-flagged Talk posts (backend #65)", () => {
  it("says the post is hidden at once, seen by the safety team for up to 90 days, then removed", () => {
    const retention = text("retention");
    expect(retention).toContain("it is hidden straight away from you and from other students");
    expect(retention).toContain("Our safety team can still see the post and its replies for up to 90 days");
    expect(retention).toContain("After 90 days it is removed.");
    expect(retention).toContain("except in the safety case below");
  });

  it("uses none of the banned words", () => {
    const retention = text("retention").toLowerCase();
    for (const w of ["journey", "wellness", "mental health", "resilience", "transform", "empower", "thrive"]) {
      expect(retention).not.toContain(w);
    }
  });
});
