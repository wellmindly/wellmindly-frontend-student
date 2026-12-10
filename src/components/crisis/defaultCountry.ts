/**
 * Pick the country the /crisis page opens on, from the device's timezone and
 * locale.
 *
 * The device's own country wins even when we have no helplines for it: the page
 * then says so plainly (see UnlistedCountryNotice) instead of quietly showing
 * the United States list to someone who is not in the United States. Only when
 * the device gives no usable signal at all does it fall back to the United
 * States, then the first available country.
 */

/** IANA zone -> ISO 3166 region. Not exhaustive: an unknown zone falls through to the locale. */
const TIMEZONE_REGION: Record<string, string> = {
  "Asia/Kolkata": "IN", "Asia/Calcutta": "IN",
  "Europe/London": "GB",
  "Asia/Dubai": "AE",
  "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US",
  "America/Phoenix": "US", "America/Anchorage": "US", "Pacific/Honolulu": "US", "America/Detroit": "US",
  "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA", "America/Halifax": "CA",
  "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Australia/Brisbane": "AU", "Australia/Perth": "AU",
  "Australia/Adelaide": "AU", "Australia/Hobart": "AU", "Australia/Darwin": "AU",
  "Pacific/Auckland": "NZ",
  "Asia/Tokyo": "JP", "Asia/Seoul": "KR", "Asia/Shanghai": "CN", "Asia/Hong_Kong": "HK", "Asia/Singapore": "SG",
  "Asia/Karachi": "PK", "Asia/Dhaka": "BD", "Asia/Kathmandu": "NP", "Asia/Colombo": "LK", "Asia/Manila": "PH",
  "Asia/Jakarta": "ID", "Asia/Kuala_Lumpur": "MY", "Asia/Bangkok": "TH", "Asia/Ho_Chi_Minh": "VN",
  "Asia/Riyadh": "SA", "Asia/Qatar": "QA",
  "Africa/Lagos": "NG", "Africa/Nairobi": "KE", "Africa/Johannesburg": "ZA", "Africa/Cairo": "EG", "Africa/Accra": "GH",
  "Europe/Paris": "FR", "Europe/Berlin": "DE", "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Amsterdam": "NL",
  "Europe/Dublin": "IE", "Europe/Istanbul": "TR", "Europe/Moscow": "RU",
  "America/Sao_Paulo": "BR", "America/Mexico_City": "MX", "America/Argentina/Buenos_Aires": "AR", "America/Bogota": "CO",
  // Ecuador: mainland and the Galápagos, so a phone there opens on Ecuador's helplines.
  "America/Guayaquil": "EC", "Pacific/Galapagos": "EC",
};

/**
 * Names the helpline data may use where they differ from Intl's English name for the region.
 * Matched against the listed country names, so a listed country is never reported as unlisted
 * and never appears twice in the country control. Add to this when the data gains a country
 * whose name differs from Intl.DisplayNames('en') (the test in crisisFallback.test.ts checks
 * every country currently listed).
 */
export const REGION_ALIASES: Record<string, string[]> = {
  GB: ["England", "Scotland", "Wales", "Northern Ireland", "Great Britain", "United Kingdom", "UK"],
  KR: ["Korea", "South Korea", "Republic of Korea"],
  KP: ["North Korea"],
  TR: ["Turkey", "Türkiye", "Turkiye"],
  CZ: ["Czechia", "Czech Republic"],
  RU: ["Russia", "Russian Federation"],
  IR: ["Iran", "Islamic Republic of Iran"],
  TW: ["Taiwan"],
  HK: ["Hong Kong", "Hong Kong SAR China"],
  MO: ["Macau", "Macao"],
  CI: ["Ivory Coast", "Côte d'Ivoire", "Cote d'Ivoire"],
  MK: ["Macedonia", "North Macedonia"],
  MM: ["Myanmar", "Burma", "Myanmar (Burma)"],
  SZ: ["Eswatini", "Swaziland"],
  CV: ["Cape Verde", "Cabo Verde"],
  CD: ["Congo (DRC)", "Democratic Republic of the Congo", "DR Congo", "Congo - Kinshasa"],
  CG: ["Republic of the Congo", "Congo-Brazzaville", "Congo - Brazzaville"],
  PS: ["Palestine", "Palestinian Territories", "State of Palestine"],
  US: ["United States", "United States of America", "USA"],
  AE: ["United Arab Emirates", "UAE"],
  VN: ["Vietnam", "Viet Nam"],
  LA: ["Laos", "Lao PDR"],
  SY: ["Syria", "Syrian Arab Republic"],
  MD: ["Moldova", "Republic of Moldova"],
  BO: ["Bolivia", "Bolivia (Plurinational State of)"],
  VE: ["Venezuela", "Venezuela (Bolivarian Republic of)"],
  TZ: ["Tanzania", "United Republic of Tanzania"],
  BN: ["Brunei", "Brunei Darussalam"],
  TL: ["East Timor", "Timor-Leste"],
  NL: ["Netherlands", "The Netherlands", "Holland"],
  BS: ["Bahamas", "The Bahamas"],
  GM: ["Gambia", "The Gambia"],
};

export interface CountryGuess {
  /** The country to open on. */
  country: string;
  /** False when the device is in a country we have no helplines for. */
  listed: boolean;
}

function regionNames(region: string): string[] {
  const names = [...(REGION_ALIASES[region] ?? [])];
  try {
    const n = new Intl.DisplayNames(["en"], { type: "region" }).of(region);
    if (n && n !== region && !names.includes(n)) names.push(n);
  } catch {
    /* older engines: fall back to the code below */
  }
  if (names.length === 0) names.push(region);
  return names;
}

/**
 * Resolve a region code to the name used in `available` (any known spelling), or, when
 * unlisted, to Intl's English name for it.
 */
export function resolveRegion(region: string, available: string[]): { name: string; listed: boolean } {
  const names = regionNames(region);
  const hit = names.find((n) => available.includes(n));
  if (hit) return { name: hit, listed: true };
  let display = names[names.length - 1];
  try {
    display = new Intl.DisplayNames(["en"], { type: "region" }).of(region) ?? display;
  } catch {
    /* keep the last known name */
  }
  return { name: display, listed: false };
}

export function guessCountry(available: string[], timeZone?: string, language?: string): CountryGuess {
  const zoneRegion = timeZone ? TIMEZONE_REGION[timeZone] : undefined;
  const localeRegion = language?.split("-")[1]?.toUpperCase();
  // The timezone says where the phone is; the language only where its owner is from.
  const region = zoneRegion ?? (localeRegion && /^[A-Z]{2}$/.test(localeRegion) ? localeRegion : undefined);
  if (region) {
    const r = resolveRegion(region, available);
    return { country: r.name, listed: r.listed };
  }
  if (available.includes("United States")) return { country: "United States", listed: true };
  return { country: available[0] ?? "United States", listed: true };
}

export function guessCountryFromDevice(available: string[]): CountryGuess {
  let tz: string | undefined;
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    tz = undefined;
  }
  const lang = typeof navigator !== "undefined" ? navigator.language : undefined;
  return guessCountry(available, tz, lang);
}
