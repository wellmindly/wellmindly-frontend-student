import { describe, it, expect } from "vitest";
import { PRIVACY_POLICY } from "../pages/legal/legalContent";

/* Owner decision, 22 Dec 2026: an optional year and faculty question, and
   campus mood trends for universities (groups of 10 or more only; backend
   MIN_COHORT_SIZE = 10). The policy says both. */
const section = (id: string) => JSON.stringify(PRIVACY_POLICY.sections.find((s) => s.id === id)?.blocks ?? []);

describe("privacy policy: optional study details and campus trends", () => {
  it("lists optional study details under what we collect", () => {
    expect(section("info-we-collect")).toContain("Optional study details: year of study and faculty, if you choose to give them.");
  });

  it("says universities see only totals for 10 or more students, beside the no-individual-data line", () => {
    const sharing = section("sharing");
    const individual = sharing.indexOf("We do not share your individual check-ins");
    const totals = sharing.indexOf(
      "Your university may see campus totals and trends built from many students' check-ins, assessments and optional study details, only for groups of 10 or more students and never anything about you individually.",
    );
    expect(individual).toBeGreaterThan(-1);
    expect(totals).toBeGreaterThan(individual);
  });

  it("is dated on or after the decision", () => {
    expect(new Date(PRIVACY_POLICY.updated).getTime()).toBeGreaterThanOrEqual(new Date("December 22, 2026").getTime());
  });
});
