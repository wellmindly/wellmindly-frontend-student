import { describe, it, expect } from "vitest";
import { guessCountry, resolveRegion } from "../components/crisis/defaultCountry";
import { FALLBACK_HOTLINES } from "../components/crisis/fallbackHotlines";

const AVAILABLE = ["England", "India", "United States"];

describe("guessCountry", () => {
  it("opens on the UAE for Asia/Dubai, online and offline", () => {
    expect(guessCountry(["United Arab Emirates", "United States"], "Asia/Dubai", "en-US")).toEqual({
      country: "United Arab Emirates",
      listed: true,
    });
    const offline = [...new Set(FALLBACK_HOTLINES.map((h) => h.country))];
    expect(guessCountry(offline, "Asia/Dubai", "ar-AE")).toEqual({ country: "United Arab Emirates", listed: true });
    const uae = FALLBACK_HOTLINES.filter((h) => h.country === "United Arab Emirates");
    expect(uae).toHaveLength(1);
    expect(uae[0].name).toBe("800 HOPE Mental Health Support Line");
    expect(uae[0].phone).toBe("8004673");
  });

  it("opens on Ecuador for Ecuador's time zones, mainland and Galápagos", () => {
    const withEcuador = ["Ecuador", "United States", "India"];
    expect(guessCountry(withEcuador, "America/Guayaquil", "en-US")).toEqual({ country: "Ecuador", listed: true });
    expect(guessCountry(withEcuador, "Pacific/Galapagos", "en-US")).toEqual({ country: "Ecuador", listed: true });
    // Offline too: the bundled list carries Ecuador's line, so the page never opens empty there.
    const offline = [...new Set(FALLBACK_HOTLINES.map((h) => h.country))];
    expect(guessCountry(offline, "America/Guayaquil", "es-EC")).toEqual({ country: "Ecuador", listed: true });
    expect(FALLBACK_HOTLINES.find((h) => h.country === "Ecuador")?.phone).toBe("171");
    // Other zones are unchanged.
    expect(guessCountry(withEcuador, "America/New_York", "es-EC")).toEqual({ country: "United States", listed: true });
  });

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

// Every country name in the production helpline list (GET /students/hotlines) and the backend
// seed file prisma/data/hotlines.json, with its ISO region. Intl names some of them differently
// ("South Korea", "Türkiye", "United Kingdom"); each must still resolve back to the listed name.
const LISTED_REGIONS: Record<string, string> = {
  "Algeria": "DZ",
  "Argentina": "AR",
  "Armenia": "AM",
  "Australia": "AU",
  "Austria": "AT",
  "Azerbaijan": "AZ",
  "Bangladesh": "BD",
  "Barbados": "BB",
  "Belarus": "BY",
  "Belgium": "BE",
  "Bolivia": "BO",
  "Botswana": "BW",
  "Brazil": "BR",
  "Bulgaria": "BG",
  "Canada": "CA",
  "Chile": "CL",
  "China": "CN",
  "Colombia": "CO",
  "Croatia": "HR",
  "Cyprus": "CY",
  "Denmark": "DK",
  "Ecuador": "EC",
  "Egypt": "EG",
  "England": "GB",
  "Estonia": "EE",
  "Fiji": "FJ",
  "Finland": "FI",
  "France": "FR",
  "Germany": "DD",
  "Ghana": "GH",
  "Greece": "GR",
  "Guyana": "GY",
  "Hungary": "HU",
  "Iceland": "IS",
  "India": "IN",
  "Indonesia": "ID",
  "Iran": "IR",
  "Ireland": "IE",
  "Israel": "IL",
  "Italy": "IT",
  "Japan": "JP",
  "Jordan": "JO",
  "Kenya": "KE",
  "Korea": "KR",
  "Latvia": "LV",
  "Lebanon": "LB",
  "Liberia": "LR",
  "Lithuania": "LT",
  "Luxembourg": "LU",
  "Malaysia": "MY",
  "Malta": "MT",
  "Mauritius": "MU",
  "Mexico": "MX",
  "Morocco": "MA",
  "Netherlands": "NL",
  "Norway": "NO",
  "Philippines": "PH",
  "Poland": "PL",
  "Portugal": "PT",
  "Romania": "RO",
  "Russia": "RU",
  "Serbia": "CS",
  "Singapore": "SG",
  "Slovakia": "SK",
  "Slovenia": "SI",
  "Spain": "ES",
  "Sudan": "SD",
  "Sweden": "SE",
  "Switzerland": "CH",
  "Taiwan": "TW",
  "Thailand": "TH",
  "Tonga": "TO",
  "Turkey": "TR",
  "Ukraine": "UA",
  "United Arab Emirates": "AE",
  "United States": "US",
  "Uruguay": "UY",
};

describe("listed countries resolve back to their listed name", () => {
  const listed = Object.keys(LISTED_REGIONS);

  it.each(listed)("%s", (name) => {
    const r = resolveRegion(LISTED_REGIONS[name], listed);
    expect(r).toEqual({ name, listed: true });
  });

  it("also holds when the list is only that one country (no duplicate or unlisted result)", () => {
    for (const name of ["England", "Korea", "Turkey", "Russia", "Iran", "Taiwan"]) {
      expect(resolveRegion(LISTED_REGIONS[name], [name])).toEqual({ name, listed: true });
    }
  });

  it("covers every bundled fallback country", () => {
    for (const h of FALLBACK_HOTLINES) expect(LISTED_REGIONS[h.country]).toBeTruthy();
  });

  it("recognises other spellings of the same country", () => {
    expect(resolveRegion("KR", ["South Korea"])).toEqual({ name: "South Korea", listed: true });
    expect(resolveRegion("TR", ["Türkiye"])).toEqual({ name: "Türkiye", listed: true });
    expect(resolveRegion("CZ", ["Czech Republic"])).toEqual({ name: "Czech Republic", listed: true });
    expect(resolveRegion("GB", ["Scotland"])).toEqual({ name: "Scotland", listed: true });
  });

  it("keeps device detection on the listed name", () => {
    expect(guessCountry(listed, "Asia/Seoul", "en-US")).toEqual({ country: "Korea", listed: true });
    expect(guessCountry(listed, "Europe/Istanbul", "tr-TR")).toEqual({ country: "Turkey", listed: true });
    expect(guessCountry(listed, "Europe/London", "en-GB")).toEqual({ country: "England", listed: true });
  });
});
