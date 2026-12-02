import axios from 'axios';

/**
 * Without a timeout a stalled request leaves a spinner on screen for as long as
 * the browser will wait. Ordinary calls give up after 15 s. The AI chat gets 30 s
 * because the server may try several models before it answers, and OTP email
 * sends wait on a mail server; pass `timeout: SLOW_REQUEST_TIMEOUT_MS` for those.
 */
export const REQUEST_TIMEOUT_MS = 15_000;
export const SLOW_REQUEST_TIMEOUT_MS = 30_000;

export const TIMEOUT_MESSAGE = 'That took too long. Please try again.';

/** True when axios gave up waiting (not when the server answered with an error). */
export const isTimeoutError = (err: unknown): boolean =>
  axios.isAxiosError(err) && !err.response && (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT');
