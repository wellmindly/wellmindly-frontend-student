import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import type { InternalAxiosRequestConfig } from 'axios';
import api from '../services/api';
import { currentToken, setMemoryToken } from '../lib/sessionToken';
import { AuthProvider, useAuth } from '../context/AuthContext';

const blocked = () => {
  throw new DOMException('The operation is insecure.', 'SecurityError');
};
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const jwt = (expInSeconds: number) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 's1', role: 'STUDENT', exp: Math.floor(Date.now() / 1000) + expInSeconds })}.sig`;
const USER = { id: 's1', email: 's@example.test', firstName: 'Casey', role: 'STUDENT' } as never;

/** The Authorization header the request interceptor would send for a call. */
async function sentAuthorization(): Promise<string | undefined> {
  const handlers = (api.interceptors.request as unknown as {
    handlers: { fulfilled: (c: InternalAxiosRequestConfig) => InternalAxiosRequestConfig }[];
  }).handlers;
  let config = { headers: {} } as InternalAxiosRequestConfig;
  for (const h of handlers) if (h) config = await h.fulfilled(config);
  return (config.headers as Record<string, string>).Authorization;
}

let auth: ReturnType<typeof useAuth>;
function Grab() {
  auth = useAuth();
  return null;
}

afterEach(() => {
  vi.restoreAllMocks();
  setMemoryToken(null);
  localStorage.clear();
});

describe('session token when storage is blocked', () => {
  const blockStorage = () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
  };

  it('API calls carry the token after sign-in, and stop after sign-out', async () => {
    blockStorage();
    render(<AuthProvider><Grab /></AuthProvider>);
    const token = jwt(3600);

    expect(await sentAuthorization()).toBeUndefined();
    act(() => auth.loginSuccess(token, USER));
    expect(await sentAuthorization()).toBe(`Bearer ${token}`);

    act(() => auth.logout());
    expect(await sentAuthorization()).toBeUndefined();
  });

  it('drops an expired in-memory token', () => {
    blockStorage();
    setMemoryToken(jwt(-60));
    expect(currentToken()).toBeNull();
  });
});

describe('session token when storage works (unchanged behaviour)', () => {
  it('reads the stored token and keeps nothing in memory', async () => {
    render(<AuthProvider><Grab /></AuthProvider>);
    const token = jwt(3600);
    act(() => auth.loginSuccess(token, USER));
    expect(await sentAuthorization()).toBe(`Bearer ${token}`);

    // A sign-out in another tab clears storage; this tab must not keep sending the token.
    localStorage.removeItem('token');
    expect(await sentAuthorization()).toBeUndefined();
  });
});
