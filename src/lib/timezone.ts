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

/**
 * The time zone stored on the student's account, when it is a real choice:
 * a valid IANA name other than the server default "UTC". Anything else returns
 * undefined so callers fall back to the device zone.
 */
export function storedTimeZone(user: { timezone?: unknown } | null | undefined): string | undefined {
  const tz = user?.timezone;
  if (typeof tz !== "string") return undefined;
  const name = tz.trim();
  if (!name || name.toUpperCase() === "UTC" || name.toUpperCase() === "ETC/UTC") return undefined;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: name });
    return name;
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
