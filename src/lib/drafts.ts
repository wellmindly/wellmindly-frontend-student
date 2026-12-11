import { jwtDecode } from 'jwt-decode';
import { currentToken } from './sessionToken';

/**
 * Unsent text (the WriteMindly composer, a Talk note or reply), kept in memory
 * only and keyed by the signed-in student, so a forced sign-out (the server
 * ended the session) does not lose it: after the same student signs back in,
 * it is in the field again. Never written to storage. A different student never
 * sees it: loginSuccess drops other students' drafts, and a sign-out the student
 * chose drops all of them.
 */
const drafts = new Map<string, string>();

function subjectOf(token: string | null): string | null {
  if (!token) return null;
  try {
    const { sub } = jwtDecode<{ sub?: unknown }>(token);
    return typeof sub === 'string' || typeof sub === 'number' ? String(sub) : null;
  } catch {
    return null;
  }
}

const keyFor = (owner: string, field: string) => `${owner}\u0000${field}`;

export function readDraft(field: string): string {
  const owner = subjectOf(currentToken());
  return owner ? drafts.get(keyFor(owner, field)) ?? '' : '';
}

export function writeDraft(field: string, text: string): void {
  const owner = subjectOf(currentToken());
  if (!owner) return;
  if (text.trim()) drafts.set(keyFor(owner, field), text);
  else drafts.delete(keyFor(owner, field));
}

/** Drop every draft, or every draft not written by the student who holds `token`. */
export function forgetDrafts(keepFor?: string | null): void {
  const owner = subjectOf(keepFor ?? null);
  if (!owner) {
    drafts.clear();
    return;
  }
  const prefix = `${owner}\u0000`;
  for (const key of [...drafts.keys()]) if (!key.startsWith(prefix)) drafts.delete(key);
}
