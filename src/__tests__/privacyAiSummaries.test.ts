import { describe, it, expect } from "vitest";
import { PRIVACY_POLICY } from "../pages/legal/legalContent";

/* The policy matches what the backend does (main, 24 Dec 2026):
   - routes/quizzes.ts generateSubmitFeedback -> generateQuizFeedback on submit, and
     POST /quizzes/:id/insight -> generateResultInsight: for known self-discovery
     assessments and lighter-band Wellbeing/Emotional check-ins, the assessment's name and whitelisted dimension levels
     (services/resultInsight.ts buildInsightInput) go to Gemini; no typed text; crisis
     and support-first results get none.
   - DailyCheckin stores a 1-5 rating only: there are no check-in notes. */
const all = JSON.stringify(PRIVACY_POLICY);
const section = (id: string) => JSON.stringify(PRIVACY_POLICY.sections.find((s) => s.id === id)?.blocks ?? []);

describe("privacy policy: AI summaries and check-ins", () => {
  it("lists self-discovery summaries under AI processing, with what is and is not sent", () => {
    const ai = section("ai-processing");
    expect(ai).toContain("Self-discovery summaries:");
    expect(ai).toContain("the assessment's name and your level on each of its dimensions");
    expect(ai).toContain("No typed text, name, email address or account identifier is sent.");
    expect(ai).toContain("Results that suggest you may need support get no AI summary.");
  });

  it("covers the AI summary of a lighter check-in result opened later", () => {
    const ai = section("ai-processing");
    expect(ai).toContain("Check-in insights:");
    expect(ai).toContain("when you open a check-in result that does not suggest you may need support, its name and your level on each dimension, to write a short summary.");
  });

  it("does not list check-ins as typed text in the analytics sentence", () => {
    const use = JSON.stringify(PRIVACY_POLICY.sections.map((x) => x.blocks));
    expect(use).toContain("We never send what you type (Talk notes, journal entries or chat messages) or your check-in ratings to analytics.");
    expect(use).not.toMatch(/what you type \([^)]*check-?ins?/i);
  });

  it("never mentions check-in notes", () => {
    expect(all).not.toMatch(/check-?in notes|optional notes|No notes/i);
    expect(section("info-we-collect")).toContain("emotional check-ins (a 1–5 mood rating), ");
  });

  it("has the new date (paired with the backend's POLICY_VERSIONS.privacy 2026-12-24)", () => {
    expect(PRIVACY_POLICY.updated).toBe("December 24, 2026");
  });
});
