import { describe, it, expect } from "vitest";
import { guessCountry } from "../components/crisis/defaultCountry";
import { FALLBACK_HOTLINES } from "../components/crisis/fallbackHotlines";

const AVAILABLE = ["England", "India", "United States"];

describe("guessCountry", () => {
  it("uses the timezone first", () => {
    expect(guessCountry(AVAILABLE, "Asia/Kolkata", "en-US")).toBe("India");
    expect(guessCountry(AVAILABLE, "Europe/London", "en-US")).toBe("England");
  });
  it("falls back to the locale region", () => {
    expect(guessCountry(AVAILABLE, "Pacific/Fiji", "en-IN")).toBe("India");
  });
  it("ignores a country that has no helplines listed", () => {
    expect(guessCountry(["India", "United States"], "Europe/London", "en-GB")).toBe("United States");
  });
  it("defaults to the United States, then the first country", () => {
    expect(guessCountry(AVAILABLE, "Pacific/Fiji", "fr-FR")).toBe("United States");
    expect(guessCountry(["India"], undefined, undefined)).toBe("India");
    expect(guessCountry([], undefined, undefined)).toBe("United States");
  });
});

describe("FALLBACK_HOTLINES", () => {
  it("keeps the exact numbers from the backend list", () => {
    const phones = Object.fromEntries(FALLBACK_HOTLINES.map((h) => [h.name, h.phone]));
    expect(phones["988 Suicide & Crisis Lifeline"]).toBe("988");
    expect(phones["Tele-MANAS"]).toBe("14416");
    expect(phones["AASRA"]).toBe("+912227546669");
    expect(phones["Samaritans Helpline"]).toBe("116-123");
  });
});
