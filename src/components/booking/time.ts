/* ============================================================================
   Booking time helpers
   ----------------------------------------------------------------------------
   The API speaks UTC and always will: slots come back as UTC ISO strings and a
   booking is sent back with those same strings, untouched. Everything here is
   about how a time is *shown*, which is in the student's own time zone. A
   student in India reading "08:00 UTC" has to do sums to find 1:30 PM.

   Each helper takes an optional `timeZone` so tests can pin a zone instead of
   depending on the machine they run on. In the app it is always omitted.
   ========================================================================= */

/** Short zone label for display, e.g. "IST" or "GMT+5:30". Falls back to "your time". */
export function zoneLabel(timeZone?: string, at: Date = new Date()): string {
  try {
    return (
      new Intl.DateTimeFormat(undefined, { timeZone, timeZoneName: "short" })
        .formatToParts(at)
        .find((part) => part.type === "timeZoneName")?.value || "your time"
    );
  } catch {
    return "your time";
  }
}

/** "3:30 PM" - the clock time alone, in the student's zone. */
export function formatClock(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone });
}

/** "Tue, Dec 2" - the day alone, in the student's zone. */
export function formatDay(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone });
}

/** "Tue, Dec 2 · 3:30 PM" - one line for a session row or the booking bar. */
export function formatWhen(iso: string, timeZone?: string): string {
  const day = formatDay(iso, timeZone);
  const clock = formatClock(iso, timeZone);
  return day && clock ? `${day} · ${clock}` : day || clock;
}

/** "3:30 PM – 4:30 PM" */
export function formatClockRange(startIso: string, endIso: string, timeZone?: string): string {
  return `${formatClock(startIso, timeZone)} – ${formatClock(endIso, timeZone)}`;
}

/** The YYYY-MM-DD calendar day a moment falls on in the student's zone. */
export function localDayKey(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // en-CA formats as YYYY-MM-DD.
  return d.toLocaleDateString("en-CA", { timeZone });
}

/** Whole-hour part of day in the student's zone, 0-23. */
export function localHour(iso: string, timeZone?: string): number {
  const d = new Date(iso);
  const h = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(d),
  );
  return Number.isNaN(h) ? 0 : h;
}

/**
 * The UTC dates to ask the API about so that every slot on a *local* day is
 * covered. The slots endpoint answers per UTC date, so a student in India
 * (UTC+5:30) looking at Tuesday needs Monday's evening UTC and Tuesday's UTC
 * day. One date for most zones, two for the rest.
 */
export function utcDatesForLocalDay(dayIso: string): string[] {
  const [y, m, d] = dayIso.split("-").map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const next = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
  const last = new Date(next.getTime() - 1);
  const dates = [start, last].map((x) => x.toISOString().slice(0, 10));
  return Array.from(new Set(dates));
}
