import { safeLocal } from "./safeStorage";

/*
 * Whether the signed-in student had an upcoming session the last time the
 * sessions list loaded. Home uses it to decide, before the request answers,
 * whether to hold space for the Next session card: a student who had one gets
 * a skeleton of the same height (the card then drops into it), and one who had
 * none gets nothing (and usually still has none). So Home does not jump in
 * either common case. Only a change since the last load (a new booking made
 * elsewhere, a session that ended) moves anything.
 *
 * Kept per account id, so a second account on the same phone starts fresh.
 */
const KEY = "wm_next_session_hint";

function currentUserId(): string | null {
  try {
    const raw = safeLocal.get("user");
    const id = raw ? (JSON.parse(raw) as { id?: unknown }).id : null;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}

/** True when the last load for this account had an upcoming session. */
export function expectNextSession(): boolean {
  const id = currentUserId();
  if (!id) return false;
  try {
    const raw = safeLocal.get(KEY);
    const hint = raw ? (JSON.parse(raw) as { u?: unknown; v?: unknown }) : null;
    return hint?.u === id && hint.v === true;
  } catch {
    return false;
  }
}

/** Record whether this account has an upcoming session now. */
export function rememberNextSession(hasNext: boolean): void {
  const id = currentUserId();
  if (!id) return;
  safeLocal.set(KEY, JSON.stringify({ u: id, v: hasNext }));
}

/** Drop the hint. Called on every sign-out and session end, so a shared phone
 *  keeps no trace that the last student had a counselor session. */
export function forgetNextSession(): void {
  safeLocal.remove(KEY);
}
