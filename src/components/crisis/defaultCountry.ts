/**
 * Pick the country the /crisis page opens on, from the device's timezone and
 * locale. Only returns a country that is in `available`; otherwise falls back
 * to the United States, then the first available country.
 */

const TIMEZONE_COUNTRY: Record<string, string> = {
  "Asia/Kolkata": "India",
  "Asia/Calcutta": "India",
  "Europe/London": "England",
  "Asia/Dubai": "United Arab Emirates",
};

const REGION_COUNTRY: Record<string, string> = {
  IN: "India",
  GB: "England",
  US: "United States",
  AE: "United Arab Emirates",
};

export function guessCountry(
  available: string[],
  timeZone?: string,
  language?: string,
): string {
  const fromZone = timeZone ? TIMEZONE_COUNTRY[timeZone] : undefined;
  const region = language?.split("-")[1]?.toUpperCase();
  const fromLocale = region ? REGION_COUNTRY[region] : undefined;
  for (const c of [fromZone, fromLocale]) {
    if (c && available.includes(c)) return c;
  }
  if (available.includes("United States")) return "United States";
  return available[0] ?? "United States";
}

export function guessCountryFromDevice(available: string[]): string {
  let tz: string | undefined;
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    tz = undefined;
  }
  const lang = typeof navigator !== "undefined" ? navigator.language : undefined;
  return guessCountry(available, tz, lang);
}
