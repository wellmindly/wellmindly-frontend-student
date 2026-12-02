/**
 * The student's IANA time zone (for example "Asia/Kolkata"), or undefined when
 * the runtime cannot say. The server uses it to decide which calendar day is
 * "today" for the daily check-in, so a late-evening check-in lands on the
 * student's own date rather than the server's.
 */
export function getLocalTimeZone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === "string" && tz.length > 0 ? tz : undefined;
  } catch {
    return undefined;
  }
}

/** Query params for the daily check-in GET; omitted entirely when unknown. */
export function checkinTimezoneParams(): { timezone: string } | undefined {
  const timezone = getLocalTimeZone();
  return timezone ? { timezone } : undefined;
}

/** Body for the daily check-in POST; `timezone` is left out when unknown. */
export function checkinBody(rating: number): { rating: number; timezone?: string } {
  const timezone = getLocalTimeZone();
  return timezone ? { rating, timezone } : { rating };
}
