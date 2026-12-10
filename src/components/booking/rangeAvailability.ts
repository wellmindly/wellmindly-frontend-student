import { useEffect, useState } from "react";
import api from "../../services/api";
import { localDayKey, utcDatesForLocalDay } from "./time";

/** Local day -> counselors with at least one bookable time that day. */
export type RangeAvailability = Map<string, Set<string>>;

/**
 * Collapse slot responses into which counselors are free on which local day.
 * Only bookable times that have not started count.
 */
export function availabilityByDay(
  responses: unknown[],
  days: string[],
  now: number = Date.now(),
): RangeAvailability {
  const wanted = new Set(days);
  const out: RangeAvailability = new Map();
  for (const res of responses) {
    const groups = (res as { data?: { data?: unknown } })?.data?.data;
    if (!Array.isArray(groups)) continue;
    for (const entry of groups as Array<Record<string, unknown>>) {
      const slots = Array.isArray(entry.slots) ? (entry.slots as Array<Record<string, unknown>>) : [];
      for (const s of slots) {
        if (!s.isAvailable || typeof s.startTime !== "string") continue;
        if (new Date(s.startTime).getTime() <= now) continue;
        const day = localDayKey(s.startTime);
        if (!wanted.has(day)) continue;
        const id = String(s.counselorId || entry.id || entry.counselorId || "");
        if (!id) continue;
        if (!out.has(day)) out.set(day, new Set());
        out.get(day)!.add(id);
      }
    }
  }
  return out;
}

/** The first day in `days` (after `from`, then before it) with a free time for `counselorId`, or anyone when null. */
export function nextOpenDay(
  avail: RangeAvailability,
  days: string[],
  from: string,
  counselorId: string | null,
): string | null {
  const has = (d: string) => {
    const set = avail.get(d);
    return !!set && (counselorId ? set.has(counselorId) : set.size > 0);
  };
  const i = days.indexOf(from);
  const order = [...days.slice(i + 1), ...days.slice(0, Math.max(i, 0))];
  return order.find(has) ?? null;
}

/**
 * Fetches the whole visible range, but only while `enabled` (the chosen day has
 * nothing free), so a normal booking still costs one request per day viewed.
 * Same endpoint as the day view; nothing new on the server.
 */
export function useRangeAvailability(days: string[], enabled: boolean, version: number) {
  const [state, setState] = useState<{ key: string; avail: RangeAvailability | null; failed: boolean } | null>(null);
  const key = `${days[0]}:${days[days.length - 1]}:${version}`;

  useEffect(() => {
    if (!enabled || state?.key === key) return;
    let cancelled = false;
    const dates = Array.from(new Set(days.flatMap((d) => utcDatesForLocalDay(d))));
    Promise.all(dates.map((date) => api.get(`/v1/students/counselors/slots?date=${date}`)))
      .then((responses) => {
        if (!cancelled) setState({ key, avail: availabilityByDay(responses, days), failed: false });
      })
      .catch(() => {
        if (!cancelled) setState({ key, avail: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
    // `days` is stable for the session; `key` captures the range and refreshes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);

  const current = state?.key === key ? state : null;
  return {
    checking: enabled && !current,
    avail: current?.avail ?? null,
    failed: current?.failed ?? false,
  };
}
