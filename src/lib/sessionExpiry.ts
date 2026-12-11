import { useEffect, useSyncExternalStore } from 'react';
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
 *
 * Crisis support comes first. While a crisis surface is on screen (WriteMindly's
 * helpline card, Talk's crisis sheet) it holds the session open: a 401 then only
 * marks the session as ended, and the sign-out happens when the last hold is
 * released, if the token is still the one that got the 401. Posting a WriteMindly
 * message or a Talk note or reply never ends the session either: a 401 there
 * fails in place with the text kept, and the next ordinary call ends it.
 */
export const SESSION_ENDED_MESSAGE = 'Your session ended, please sign in again.';
/** Shown in place of a WriteMindly message, Talk note or reply that got a 401. */
export const SESSION_ENDED_SEND_MESSAGE = 'Your session ended. Sign in again to send this.';

/** A send failed because the server no longer accepts the session. */
export function isSessionEndedError(err: unknown): boolean {
  return (err as { response?: { status?: number } } | null)?.response?.status === 401;
}

/** /auth routes that need a signed-in session; every other /auth route is a sign-in, OTP or reset step. */
const AUTH_SESSION_ROUTES = new Set(['/auth/me', '/auth/account']);
/** Public endpoints whose failure must never sign anyone out (the crisis page's helplines). */
const PUBLIC_ROUTES = new Set(['/students/hotlines']);
/**
 * Sends that carry what the student wrote. The server checks the session before
 * it runs crisis detection, so a crisis message that meets a 401 gets no crisis
 * reply; signing out there (which also clears the chat) would lose it silently.
 */
const WRITING_POSTS = [/^\/chat\/message$/, /^\/talk\/rooms\/[^/]+\/notes$/, /^\/talk\/notes\/[^/]+\/replies$/];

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
  config?: { url?: string; method?: string; headers?: unknown };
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
  if ((config.method ?? 'get').toLowerCase() === 'post' && WRITING_POSTS.some((re) => re.test(path))) return false;

  return !onCrisisPage();
}

let handler: (() => void) | null = null;
let notice = false;
let holds = 0;
const holdListeners = new Set<() => void>();
const emitHolds = () => holdListeners.forEach((fn) => fn());
/** The token that got a 401 while a crisis surface held the session open. */
let pending: string | null = null;

/** AuthProvider registers how to clear the session. Returns an unregister function. */
export function onSessionEnded(fn: () => void): () => void {
  handler = fn;
  return () => {
    if (handler === fn) handler = null;
  };
}

function run(): void {
  notice = true;
  handler?.();
}

export function endSession(): void {
  if (holds > 0) {
    pending = currentToken();
    return;
  }
  run();
}

/**
 * Keep the session (and the screen) in place while crisis support is showing.
 * Returns the release function; holds are counted, and a 401 that arrived
 * meanwhile ends the session when the last one is released, unless the student
 * has signed in again since or is now on /crisis.
 */
export function holdSessionEnd(): () => void {
  holds += 1;
  emitHolds();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    emitHolds();
    if (holds > 0) return;
    const token = pending;
    pending = null;
    if (token && token === currentToken() && !onCrisisPage()) run();
  };
}

/** Hold the session open while `active` (a crisis surface is mounted or open). */
export function useSessionHold(active = true): void {
  useEffect(() => (active ? holdSessionEnd() : undefined), [active]);
}

/** Whether /login should explain why the student is there. */
export function sessionEndedNotice(): boolean {
  return notice;
}

export function clearSessionEndedNotice(): void {
  notice = false;
}

/** True while a crisis surface holds the session open. */
export function isSessionHeld(): boolean {
  return holds > 0;
}

function subscribeHolds(fn: () => void): () => void {
  holdListeners.add(fn);
  return () => holdListeners.delete(fn);
}

/**
 * Re-renders when crisis holds come and go. A "Sign in" action is only offered
 * while nothing holds the session, so it never replaces crisis support.
 */
export function useSessionHeld(): boolean {
  return useSyncExternalStore(subscribeHolds, isSessionHeld, () => false);
}
