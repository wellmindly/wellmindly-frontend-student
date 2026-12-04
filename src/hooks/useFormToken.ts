import { useCallback, useEffect, useRef } from "react";
import api from "../services/api";

/**
 * Signed form token for the newsletter/waitlist signup (backend:
 * GET /contacts/form-token). The backend ignores signups without a token, and
 * with a token less than 3 seconds old, which stops scripts that post straight
 * to the API. People never see it: the token is fetched as soon as the form is
 * shown, and in the rare case someone submits within 3 seconds, `take()` waits
 * out the rest while the button shows its "submitting" state.
 */

const MIN_AGE_MS = 3_000;
const SAFETY_MS = 300; // network time between our clock and the server's
const REFRESH_AFTER_MS = 90 * 60 * 1000; // server accepts tokens up to 2 hours old

interface Held {
  token: string;
  fetchedAt: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useFormToken(enabled = true) {
  const held = useRef<Held | null>(null);
  const inflight = useRef<Promise<void> | null>(null);

  const fetchToken = useCallback((): Promise<void> => {
    if (inflight.current) return inflight.current;
    const startedAt = Date.now();
    // Promise.resolve() so a synchronous throw in the request setup is caught below.
    inflight.current = Promise.resolve()
      .then(() => api.get<{ token?: string }>("/contacts/form-token"))
      .then((res) => {
        // Count the age from when the request started: the server issued it after that.
        held.current = res.data?.token ? { token: res.data.token, fetchedAt: startedAt } : null;
      })
      .catch(() => {
        held.current = null;
      })
      .finally(() => {
        inflight.current = null;
      });
    return inflight.current;
  }, []);

  useEffect(() => {
    if (enabled && !held.current) void fetchToken();
  }, [enabled, fetchToken]);

  /** Returns a token ready to submit (undefined if the server could not be reached), and prepares the next one. */
  const take = useCallback(async (): Promise<string | undefined> => {
    if (!held.current || Date.now() - held.current.fetchedAt > REFRESH_AFTER_MS) {
      await fetchToken();
    }
    const current = held.current;
    if (!current) return undefined;
    held.current = null;

    const wait = current.fetchedAt + MIN_AGE_MS + SAFETY_MS - Date.now();
    if (wait > 0) await sleep(wait);

    void fetchToken(); // tokens are single use; have one ready for a second signup
    return current.token;
  }, [fetchToken]);

  return take;
}
