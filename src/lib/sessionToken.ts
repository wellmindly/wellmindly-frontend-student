import { jwtDecode } from 'jwt-decode';
import { safeLocal } from './safeStorage';

/**
 * The session token when it could not be saved to storage (Safari private mode,
 * blocked site data): the sign-in then lives only in this tab's memory, and
 * without this every API call would go out unauthenticated and fail with 401.
 * Set by AuthContext's loginSuccess, cleared on logout and when the server
 * rejects the session. Storage still wins when it works, so a sign-out in
 * another tab is seen here as before. Read by the request interceptor in
 * services/api.ts.
 */
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryToken = token;
}

function isExpired(token: string): boolean {
  try {
    const { exp } = jwtDecode<{ exp?: number }>(token);
    return typeof exp === 'number' && Date.now() >= exp * 1000;
  } catch {
    return true;
  }
}

/** The token to send: the stored one, else the in-memory fallback until it expires. */
export function currentToken(): string | null {
  const stored = safeLocal.get('token');
  if (stored) return stored;
  if (memoryToken && isExpired(memoryToken)) memoryToken = null;
  return memoryToken;
}
