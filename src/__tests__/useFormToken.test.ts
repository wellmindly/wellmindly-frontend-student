import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import api from '../services/api';
import { useFormToken } from '../hooks/useFormToken';

vi.mock('../services/api', () => ({
  default: { get: vi.fn() },
}));

describe('useFormToken', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    let n = 0;
    vi.mocked(api.get).mockImplementation(async () => ({ data: { token: `token-${++n}` } }) as never);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('fetches a token when the form is shown, not before', async () => {
    const { rerender } = renderHook(({ enabled }) => useFormToken(enabled), { initialProps: { enabled: false } });
    expect(api.get).not.toHaveBeenCalled();
    rerender({ enabled: true });
    await act(async () => {});
    expect(api.get).toHaveBeenCalledWith('/contacts/form-token');
  });

  it('waits until the token is old enough when someone submits within 3 seconds', async () => {
    const { result } = renderHook(() => useFormToken());
    await act(async () => {});

    let token: string | undefined;
    const pending = result.current().then((t) => (token = t));
    await act(async () => { await vi.advanceTimersByTimeAsync(3_000); });
    expect(token).toBeUndefined();
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    await pending;
    expect(token).toBe('token-1');
  });

  it('does not wait when the form has been open a while, and fetches a fresh token for the next signup', async () => {
    const { result } = renderHook(() => useFormToken());
    await act(async () => {});
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });

    let first: string | undefined;
    await act(async () => { first = await result.current(); });
    expect(first).toBe('token-1');
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('still submits (without a token) when the token request fails', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useFormToken());
    let token: string | undefined = 'unset';
    await act(async () => { token = await result.current(); });
    expect(token).toBeUndefined();
  });
});
