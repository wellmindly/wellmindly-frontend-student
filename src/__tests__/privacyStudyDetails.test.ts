import { describe, it, expect } from "vitest";
import { PRIVACY_POLICY } from "../pages/legal/legalContent";

/* Owner decision, 22 Dec 2026: an optional year-of-study question, and campus
   mood trends for universities (groups of 10 or more only; backend
   MIN_COHORT_SIZE = 10). Year only, no faculty: a privacy review found that
   comparing a year view with a faculty view can single out small groups, so
   faculty is not collected (data minimisation). */
const section = (id: string) => JSON.stringify(PRIVACY_POLICY.sections.find((s) => s.id === id)?.blocks ?? []);

describe("privacy policy: optional study details and campus trends", () => {
  it("lists optional study details under what we collect", () => {
    expect(section("info-we-collect")).toContain("Optional study details: your year of study, if you choose to give it.");
  });

  it("says universities see only totals for 10 or more students, beside the no-individual-data line", () => {
    const sharing = section("sharing");
    const individual = sharing.indexOf("We do not share your individual check-ins");
    const totals = sharing.indexOf(
      "Your university may see campus totals and trends built from many students' check-in ratings, assessments and optional year of study, only for groups of 10 or more students and never anything about you individually.",
    );
    expect(individual).toBeGreaterThan(-1);
    expect(totals).toBeGreaterThan(individual);
  });

  it("never mentions faculty", () => {
    expect(JSON.stringify(PRIVACY_POLICY)).not.toMatch(/faculty/i);
  });

  it("is dated after the text consent records hold for December 22, 2026", () => {
    // 2026-12-23 added these lines; later changes move the date on (privacyAiSummaries pins the current one).
    expect(new Date(PRIVACY_POLICY.updated).getTime()).toBeGreaterThanOrEqual(new Date("December 23, 2026").getTime());
  });
});
