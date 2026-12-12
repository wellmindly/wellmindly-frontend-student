import { useSyncExternalStore } from "react";

/*
 * Server clock (C-16). Join windows are decided by the server's clock, so a
 * phone whose clock is wrong must not show Join too early or too late.
 * GET /v1/students/sessions/me sends `meta.serverTime` (ISO); we keep
 * offset = server time - device time and read "now" as Date.now() + offset.
 *
 * Request latency is ignored: it is well under a second, and the join window
 * is minutes wide.
 */

/**
 * Offsets larger than this are ignored (offset 0), not clamped. A gap of more
 * than a day means the value is broken (a wrong field, a bad parse, a server
 * misconfiguration), not a phone a few minutes off; clamping would still move
 * every session by a full day, while ignoring it keeps today's device-clock
 * behaviour.
 */
export const MAX_SERVER_OFFSET_MS = 24 * 60 * 60 * 1000;

/**
 * Offset in ms for a response's `meta`, or 0 when it has no usable
 * `serverTime` (an older backend) or the gap is absurd.
 */
export function offsetFromMeta(meta: unknown, deviceNow: number): number {
  const serverTime = meta && typeof meta === "object" ? (meta as { serverTime?: unknown }).serverTime : undefined;
  if (typeof serverTime !== "string") return 0;
  const server = Date.parse(serverTime);
  if (!Number.isFinite(server)) return 0;
  const offset = server - deviceNow;
  return Math.abs(offset) > MAX_SERVER_OFFSET_MS ? 0 : offset;
}

let offset = 0;
const listeners = new Set<() => void>();

/** Record the offset from a sessions response's `meta` (0 when missing or invalid). */
export function noteServerTime(meta: unknown): void {
  const next = offsetFromMeta(meta, Date.now());
  if (next === offset) return;
  offset = next;
  listeners.forEach((fn) => fn());
}

/** Current offset in ms (server minus device). */
export function serverOffset(): number {
  return offset;
}

/** The server's idea of now, in ms. */
export function serverNow(): number {
  return Date.now() + offset;
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The offset as React state, so components re-render when it changes. */
export function useServerOffset(): number {
  return useSyncExternalStore(subscribe, serverOffset, serverOffset);
}

/** Test hook: back to the device clock. */
export function resetServerClock(): void {
  offset = 0;
  listeners.forEach((fn) => fn());
}
