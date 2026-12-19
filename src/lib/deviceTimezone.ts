/*
 * The device's IANA time zone ("Asia/Kolkata"), sent as `timezone` when a
 * student signs up or signs in so emails and reminders can use local time.
 * A server that does not know the field ignores it.
 *
 * Nothing is sent when the zone is unknown or a UTC alias ("UTC", "Etc/UTC",
 * "GMT", ...): many browsers and emulators report UTC when the real zone is
 * unknown, so it would overwrite a better value with a guess.
 */
const UTC_ALIASES = new Set([
  "utc",
  "uct",
  "gmt",
  "gmt0",
  "gmt+0",
  "gmt-0",
  "greenwich",
  "universal",
  "zulu",
  "etc/utc",
  "etc/uct",
  "etc/gmt",
  "etc/gmt0",
  "etc/gmt+0",
  "etc/gmt-0",
  "etc/greenwich",
  "etc/universal",
  "etc/zulu",
]);

/** Region/City form only, e.g. "America/Argentina/Buenos_Aires". */
const IANA_ZONE = /^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+$/;

export function deviceTimezone(): string | undefined {
  let zone: unknown;
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
  if (typeof zone !== "string" || zone.length > 64) return undefined;
  if (UTC_ALIASES.has(zone.toLowerCase())) return undefined;
  return IANA_ZONE.test(zone) ? zone : undefined;
}

/** `{ timezone }` to spread into an auth request body, or nothing. */
export function timezoneField(): { timezone?: string } {
  const timezone = deviceTimezone();
  return timezone ? { timezone } : {};
}
