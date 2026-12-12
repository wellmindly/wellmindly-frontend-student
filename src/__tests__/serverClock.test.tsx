(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Asia/Kolkata';

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  MAX_SERVER_OFFSET_MS,
  noteServerTime,
  offsetFromMeta,
  resetServerClock,
  serverNow,
  serverOffset,
} from '../lib/serverClock';
import { MySessionsList } from '../components/booking/MySessionsList';
import { NextSessionCard } from '../components/dashboard/overview/NextSessionCard';
import type { BookedSession } from '../components/booking/types';

const get = vi.fn();
vi.mock('../services/api', () => ({
  default: { get: (...a: unknown[]) => get(...a) },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));

const MIN = 60_000;
/** The server's real time in these tests. */
const SERVER = new Date('2026-06-01T04:00:00Z').getTime();
const iso = (ms: number) => new Date(ms).toISOString();

const session = (startMs: number): BookedSession => ({
  id: 's1',
  status: 'CONFIRMED',
  startTime: iso(startMs),
  endTime: iso(startMs + 60 * MIN),
  meetingLink: 'https://meet.jit.si/room',
  counselor: { user: { firstName: 'Asha', lastName: 'Rao' } },
});

function renderList(list: BookedSession[]) {
  return render(
    <MySessionsList
      loadingMySessions={false}
      mySessions={list}
      onOpenFeedback={vi.fn()}
      onOpenCancel={vi.fn()}
      cancelStatusMessage={null}
      onBook={vi.fn()}
    />,
  );
}

/** Device clock set `skewMin` minutes away from the server's. */
const deviceClock = (skewMin: number) => vi.useFakeTimers({ toFake: ['Date'], now: SERVER + skewMin * MIN });

beforeEach(() => {
  resetServerClock();
  get.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  resetServerClock();
});

describe('offsetFromMeta', () => {
  it('is server time minus device time', () => {
    expect(offsetFromMeta({ serverTime: iso(SERVER) }, SERVER + 15 * MIN)).toBe(-15 * MIN);
    expect(offsetFromMeta({ serverTime: iso(SERVER) }, SERVER - 7 * MIN)).toBe(7 * MIN);
    expect(offsetFromMeta({ serverTime: iso(SERVER) }, SERVER)).toBe(0);
  });

  it('is 0 when meta or serverTime is missing or invalid (an older backend)', () => {
    for (const meta of [undefined, null, {}, 'x', { serverTime: 123 }, { serverTime: '' }, { serverTime: 'not a date' }]) {
      expect(offsetFromMeta(meta, SERVER)).toBe(0);
    }
  });

  it('ignores an absurd offset (over 24 h) rather than clamping it', () => {
    expect(offsetFromMeta({ serverTime: iso(SERVER) }, SERVER - MAX_SERVER_OFFSET_MS)).toBe(MAX_SERVER_OFFSET_MS);
    expect(offsetFromMeta({ serverTime: iso(SERVER) }, SERVER - MAX_SERVER_OFFSET_MS - 1)).toBe(0);
    expect(offsetFromMeta({ serverTime: iso(SERVER) }, SERVER + 3 * MAX_SERVER_OFFSET_MS)).toBe(0);
    expect(offsetFromMeta({ serverTime: '1970-01-01T00:00:00Z' }, SERVER)).toBe(0);
  });
});

describe('server clock', () => {
  it('serverNow is Date.now() plus the noted offset; missing meta resets it', () => {
    deviceClock(15);
    noteServerTime({ serverTime: iso(SERVER) });
    expect(serverOffset()).toBe(-15 * MIN);
    expect(serverNow()).toBe(SERVER);
    noteServerTime(undefined);
    expect(serverOffset()).toBe(0);
    expect(serverNow()).toBe(SERVER + 15 * MIN);
  });
});

describe('a skewed device clock still shows the right join state', () => {
  it('device 15 min fast: 20 min before the start, Join is not open yet', () => {
    deviceClock(15); // the device thinks the session starts in 5 minutes
    noteServerTime({ serverTime: iso(SERVER) });
    renderList([session(SERVER + 20 * MIN)]);
    // 04:10Z is 09:40 IST: ten minutes before the 04:20Z start, on the server's clock.
    expect(screen.getByRole('button', { name: /Join at 9:40/i })).toBeDisabled();
    expect(screen.queryByRole('link', { name: /Join/ })).not.toBeInTheDocument();
  });

  it('device 15 min fast without meta (older backend): today’s device-clock behaviour', () => {
    deviceClock(15);
    noteServerTime({});
    renderList([session(SERVER + 20 * MIN)]);
    expect(screen.getByRole('link', { name: /Join/ })).toBeInTheDocument();
  });

  it('device 15 min slow: 5 min before the start, Join is open', () => {
    deviceClock(-15); // the device thinks the session is 20 minutes away
    noteServerTime({ serverTime: iso(SERVER) });
    renderList([session(SERVER + 5 * MIN)]);
    expect(screen.getByRole('link', { name: /Join/ })).toHaveAttribute('href', 'https://meet.jit.si/room');
  });

  it('the list re-renders when the offset arrives', () => {
    deviceClock(-15);
    renderList([session(SERVER + 5 * MIN)]);
    expect(screen.queryByRole('link', { name: /Join/ })).not.toBeInTheDocument();
    act(() => noteServerTime({ serverTime: iso(SERVER) }));
    expect(screen.getByRole('link', { name: /Join/ })).toBeInTheDocument();
  });

  it('NextSessionCard takes the offset from the sessions response', async () => {
    deviceClock(-15);
    get.mockResolvedValue({
      data: { success: true, data: [session(SERVER + 5 * MIN)], meta: { serverTime: iso(SERVER) } },
    });
    render(<NextSessionCard onOpenSessions={vi.fn()} />);
    expect(await screen.findByRole('link', { name: /Join/ })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/v1/students/sessions/me');
    expect(serverOffset()).toBe(15 * MIN);
  });

  it('NextSessionCard with no meta keeps the device clock', async () => {
    deviceClock(-15);
    get.mockResolvedValue({ data: { success: true, data: [session(SERVER + 5 * MIN)] } });
    render(<NextSessionCard onOpenSessions={vi.fn()} />);
    expect(await screen.findByText(/with Asha/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Join/ })).not.toBeInTheDocument();
    expect(serverOffset()).toBe(0);
  });
});
