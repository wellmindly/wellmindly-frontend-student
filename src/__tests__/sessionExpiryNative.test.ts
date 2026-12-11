import { describe, it, expect, vi } from 'vitest';
import { AxiosError } from 'axios';

// The Capacitor app runs the same api module; only the base URL differs.
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }));

import api from '../services/api';
import { currentToken, setMemoryToken } from '../lib/sessionToken';
import { onSessionEnded, sessionEndedNotice } from '../lib/sessionExpiry';

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const jwt = `${b64({ alg: 'HS256' })}.${b64({ sub: 's1', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`;

describe('native app', () => {
  it('ends the session once on a 401, and not on a 403', async () => {
    localStorage.setItem('token', jwt);
    const ended = vi.fn(() => {
      setMemoryToken(null);
      localStorage.removeItem('token');
    });
    const off = onSessionEnded(ended);
    let status = 403;
    api.defaults.adapter = async (config) => {
      throw new AxiosError('failed', 'ERR_BAD_REQUEST', config, {}, {
        status, statusText: '', headers: {}, config, data: {},
      });
    };

    await expect(api.get('/talk/rooms')).rejects.toBeTruthy();
    expect(ended).not.toHaveBeenCalled();
    expect(api.defaults.baseURL).toMatch(/^https?:\/\//);

    status = 401;
    await Promise.allSettled([api.get('/talk/rooms'), api.get('/students/me/results')]);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(currentToken()).toBeNull();
    expect(sessionEndedNotice()).toBe(true);
    off();
  });
});
