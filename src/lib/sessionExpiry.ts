import { currentToken } from './sessionToken';

/**
 * Global handling of a session the server no longer accepts (token expired,
 * account suspended, durable lockout, secret rotated). Without it the app kept
 * showing a signed-in dashboard while every call failed with 401.
 *
 * services/api.ts runs `shouldEndSession` on every failed response; when it says
 * yes, `endSession` asks AuthContext to clear the session (stored and in-memory
 * token). ProtectedRoute then sends the student to /login, which shows
 * SESSION_ENDED_MESSAGE. Public pages just become signed out, with no redirect.
 * Same path on web and in the Capacitor app.
 */
export const SESSION_ENDED_MESSAGE = 'Your session ended, please sign in again.';

/** /auth routes that need a signed-in session; every other /auth route is a sign-in, OTP or reset step. */
const AUTH_SESSION_ROUTES = new Set(['/auth/me', '/auth/account']);
/** Public endpoints whose failure must never sign anyone out (the crisis page's helplines). */
const PUBLIC_ROUTES = new Set(['/students/hotlines']);

function pathOf(url: string | undefined): string {
  if (!url) return '';
  let path = url.split(/[?#]/)[0];
  const api = path.indexOf('/api/');
  if (/^https?:\/\//i.test(path)) path = api >= 0 ? path.slice(api + 4) : new URL(path).pathname;
  if (!path.startsWith('/')) path = `/${path}`;
  return path.replace(/\/+$/, '') || '/';
}

function authorizationOf(headers: unknown): string | undefined {
  if (!headers || typeof headers !== 'object') return undefined;
  const h = headers as { get?: (k: string) => unknown; Authorization?: unknown; authorization?: unknown };
  const value = typeof h.get === 'function' ? h.get('Authorization') : (h.Authorization ?? h.authorization);
  return typeof value === 'string' ? value : undefined;
}

function onCrisisPage(): boolean {
  if (typeof window === 'undefined') return false;
  return /\/crisis\/?$/.test(window.location.pathname);
}

interface FailedRequest {
  response?: { status?: number };
  config?: { url?: string; headers?: unknown };
}

/**
 * True only for a 401 on an authenticated call made with the session this tab
 * still holds. A 403 is a permission error and stays one. A call sent without
 * a token (public pages) never qualifies, and neither does a call made with a
 * token that has since been replaced or cleared, which is also what stops a
 * burst of 401s from ending the session more than once.
 */
export function shouldEndSession(error: unknown): boolean {
  const { response, config } = (error ?? {}) as FailedRequest;
  if (response?.status !== 401 || !config) return false;

  const token = currentToken();
  if (!token || authorizationOf(config.headers) !== `Bearer ${token}`) return false;

  const path = pathOf(config.url);
  if (PUBLIC_ROUTES.has(path)) return false;
  if (path.startsWith('/auth/') && !AUTH_SESSION_ROUTES.has(path)) return false;

  return !onCrisisPage();
}

let handler: (() => void) | null = null;
let notice = false;

/** AuthProvider registers how to clear the session. Returns an unregister function. */
export function onSessionEnded(fn: () => void): () => void {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}

export function endSession(): void {
  notice = true;
  handler?.();
}

/** Whether /login should explain why the student is there. */
export function sessionEndedNotice(): boolean {
  return notice;
}

export function clearSessionEndedNotice(): void {
  notice = false;
}
