import { describe, it, expect } from "vitest";
import { guessCountry } from "../components/crisis/defaultCountry";
import { FALLBACK_HOTLINES } from "../components/crisis/fallbackHotlines";

const AVAILABLE = ["England", "India", "United States"];

describe("guessCountry", () => {
  it("uses the timezone first", () => {
    expect(guessCountry(AVAILABLE, "Asia/Kolkata", "en-US")).toEqual({ country: "India", listed: true });
    expect(guessCountry(AVAILABLE, "Europe/London", "en-US")).toEqual({ country: "England", listed: true });
  });
  it("falls back to the locale region when the timezone is unknown", () => {
    expect(guessCountry(AVAILABLE, "Pacific/Fiji", "en-IN")).toEqual({ country: "India", listed: true });
  });
  it("keeps the device country when it has no helplines, instead of switching to the US", () => {
    expect(guessCountry(["India", "United States"], "Europe/London", "en-GB")).toEqual({ country: "United Kingdom", listed: false });
    expect(guessCountry(AVAILABLE, "Europe/Paris", "en-US")).toEqual({ country: "France", listed: false });
    expect(guessCountry(AVAILABLE, "Pacific/Fiji", "fr-FR")).toEqual({ country: "France", listed: false });
  });
  it("defaults to the United States, then the first country, only with no signal at all", () => {
    expect(guessCountry(AVAILABLE, "Pacific/Fiji", "en")).toEqual({ country: "United States", listed: true });
    expect(guessCountry(["India"], undefined, undefined)).toEqual({ country: "India", listed: true });
    expect(guessCountry([], undefined, undefined)).toEqual({ country: "United States", listed: true });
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
