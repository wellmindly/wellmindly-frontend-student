import { describe, it, expect } from "vitest";
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from "../pages/legal/legalContent";

/* The policy says exactly what happens: Google Analytics with IP anonymisation
   on the web, only after consent, and nothing in the apps. Clarity never loads
   (enableClarity is false), there are no session recordings, and the fonts are
   self-hosted (index.css), so none of those may be claimed. */
const all = JSON.stringify([PRIVACY_POLICY, TERMS_OF_SERVICE]);
const section = (id: string) => JSON.stringify(PRIVACY_POLICY.sections.find((s) => s.id === id) ?? {});

describe("privacy policy and terms: analytics claims match the code", () => {
  it("names no Clarity, session recordings or Google Fonts", () => {
    expect(all).not.toMatch(/clarity|session record|recordings|google fonts/i);
  });

  it("says GA with IP anonymisation, web only, after consent, and none in the apps", () => {
    const s6 = section("google-services");
    expect(s6).toContain("On the web we use Google Analytics with IP anonymization");
    expect(s6).toContain("It only starts if you accept analytics in the cookie banner.");
    expect(s6).toContain("The Android and iOS apps do not use analytics");
  });
});
