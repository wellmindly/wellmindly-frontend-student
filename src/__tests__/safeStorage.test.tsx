import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { safeLocal, safeSession } from '../lib/safeStorage';
import { AuthProvider, useAuth } from '../context/AuthContext';

const blocked = () => {
  throw new DOMException('The operation is insecure.', 'SecurityError');
};

function Probe() {
  const { user, isLoading } = useAuth();
  return <p>{isLoading ? 'loading' : user ? 'signed in' : 'signed out'}</p>;
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('safeStorage', () => {
  it('reads null and skips writes when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(safeLocal.get('token')).toBeNull();
    expect(() => safeLocal.set('token', 'x')).not.toThrow();
    expect(() => safeLocal.remove('token')).not.toThrow();
    expect(safeSession.get('k')).toBeNull();
  });

  it('survives window.localStorage itself throwing', () => {
    const desc = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', { configurable: true, get: blocked });
    try {
      expect(safeLocal.get('token')).toBeNull();
      expect(() => safeLocal.set('token', 'x')).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', desc);
    }
  });

  it('works normally when storage works', () => {
    safeLocal.set('k', 'v');
    expect(safeLocal.get('k')).toBe('v');
    safeLocal.remove('k');
    expect(safeLocal.get('k')).toBeNull();
  });
});

describe('AuthProvider with blocked or corrupt storage', () => {
  it('treats blocked storage as signed out instead of crashing', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('signed out')).toBeTruthy());
  });

  it('treats a corrupt stored user as signed out', async () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '');
    localStorage.setItem('token', `${b64({ alg: 'HS256' })}.${b64({ exp })}.sig`);
    localStorage.setItem('user', '{not json');
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('signed out')).toBeTruthy());
  });
});
