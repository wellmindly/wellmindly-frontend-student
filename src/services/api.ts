import axios from 'axios';
import { Capacitor } from '@capacitor/core';
import { REQUEST_TIMEOUT_MS, TIMEOUT_MESSAGE, isTimeoutError } from './requestTimeouts';
import { safeLocal } from '../lib/safeStorage';

let baseURL = import.meta.env.VITE_API_URL || 'https://api.wellmindly.com/api';

if (Capacitor.isNativePlatform()) {
  if (!baseURL || !baseURL.startsWith('http')) {
    baseURL = 'https://api.wellmindly.com/api';
  }
}

const api = axios.create({
  baseURL,
  timeout: REQUEST_TIMEOUT_MS,
});

/**
 * Pull a displayable string out of an axios error.
 *
 * The API answers in two shapes: the v1 routes and the global error handler send
 * `{ error: { code, message } }`, while the older routes send `{ error: "text" }`.
 * Passing `data.error` straight into state is what broke here - React throws
 * "Objects are not valid as a React child" and takes the page down, so an error
 * banner became a blank screen.
 */
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  const payload = (err as { response?: { data?: { error?: unknown; message?: unknown } } })?.response?.data;
  const error = payload?.error;

  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (typeof payload?.message === 'string' && payload.message.trim()) return payload.message;
  // An axios error with no server payload is a transport failure, and its
  // message ("Network Error", "timeout of 0ms exceeded") means nothing to a
  // student - the caller's fallback says what actually went wrong for them.
  if (isTimeoutError(err)) return TIMEOUT_MESSAGE;
  if (axios.isAxiosError(err)) return fallback;
  if (err instanceof Error && err.message) return err.message;

  return fallback;
};

api.interceptors.request.use(
  (config) => {
    const token = safeLocal.get('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export default api;
