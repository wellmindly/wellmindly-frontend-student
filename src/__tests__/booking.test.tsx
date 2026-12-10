// Pin the zone before anything reads it, so local-time assertions do not depend on the machine.
(globalThis as any).process.env.TZ = 'Asia/Kolkata';

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import {
  formatClock,
  formatClockRange,
  localDayKey,
  localHour,
  utcDatesForLocalDay,
} from '../components/booking/time';
import { CounselorBookingView } from '../components/booking/CounselorBookingView';

const get = vi.fn();
const post = vi.fn();
vi.mock('../services/api', () => ({
  default: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));

let user: Record<string, unknown> = { id: 'u1', universityId: 'uni1' };
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user }) }));

describe('booking time helpers', () => {
  it('shows a UTC instant on the student\'s own clock', () => {
    expect(formatClock('2026-12-02T08:00:00Z', 'Asia/Kolkata')).toMatch(/1:30/);
    expect(formatClockRange('2026-12-02T08:00:00Z', '2026-12-02T09:00:00Z', 'Asia/Kolkata')).toMatch(/1:30.*2:30/);
    expect(formatClock('2026-12-02T08:00:00Z', 'UTC')).toMatch(/8:00/);
  });

  it('assigns the local calendar day, which can differ from the UTC day', () => {
    expect(localDayKey('2026-12-01T20:00:00Z', 'Asia/Kolkata')).toBe('2026-12-02');
    expect(localDayKey('2026-12-01T20:00:00Z', 'UTC')).toBe('2026-12-01');
    expect(localHour('2026-12-01T20:00:00Z', 'Asia/Kolkata')).toBe(1);
  });

  it('asks for both UTC dates a local day touches', () => {
    // IST is UTC+5:30, so local 2 Dec runs from 1 Dec 18:30Z to 2 Dec 18:30Z.
    expect(utcDatesForLocalDay('2026-12-02')).toEqual(['2026-12-01', '2026-12-02']);
  });
});

const counselors = [
  { id: 'c1', userId: 'u1', name: 'Asha Rao', credentials: 'MA', specializations: [], bio: 'Bio', avatarUrl: '', averageRating: null, totalReviews: 0 },
  { id: 'c2', userId: 'u2', name: 'Daniel Okafor', credentials: 'MSc', specializations: [], bio: 'Bio', avatarUrl: '', averageRating: null, totalReviews: 0 },
];

// 2026-06-01 04:00Z is 09:30 in Kolkata. Slots on the UTC day, hourly from 06:00Z (11:30 IST).
const slotsFor = (date: string) =>
  counselors.map((c) => ({
    id: c.id,
    slots: [6, 7].map((h) => ({
      startTime: `${date}T0${h}:00:00.000Z`,
      endTime: `${date}T0${h + 1}:00:00.000Z`,
      counselorId: c.id,
      isAvailable: c.id === 'c1' || h === 7,
    })),
  }));

function routes() {
  get.mockImplementation((url: string) => {
    if (url.startsWith('/v1/students/counselors/slots')) {
      const date = new URL(url, 'http://x').searchParams.get('date')!;
      return Promise.resolve({ data: { success: true, data: slotsFor(date) } });
    }
    if (url === '/v1/students/counselors') return Promise.resolve({ data: { success: true, data: counselors } });
    if (url === '/v1/students/sessions/me') return Promise.resolve({ data: { success: true, data: [] } });
    return Promise.reject(new Error('unmocked ' + url));
  });
}

const click = (el: HTMLElement) => fireEvent.click(el);

const renderView = () =>
  render(
    <MemoryRouter>
      <CounselorBookingView />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T04:00:00Z') });
  get.mockReset();
  post.mockReset();
  user = { id: 'u1', universityId: 'uni1' };
  routes();
});
afterEach(() => vi.useRealTimers());

describe('CounselorBookingView', () => {
  it('a counselor with nothing in the whole two weeks gets a plain empty state, not a blank grid', async () => {
    // Daniel (c2) has no bookable time on any day; Asha (c1) only on 5 June.
    get.mockImplementation((url: string) => {
      if (url.startsWith('/v1/students/counselors/slots')) {
        const date = new URL(url, 'http://x').searchParams.get('date')!;
        const open = date === '2026-06-05';
        return Promise.resolve({
          data: {
            success: true,
            data: counselors.map((c) => ({
              id: c.id,
              slots: [{ startTime: `${date}T08:00:00.000Z`, endTime: `${date}T09:00:00.000Z`, counselorId: c.id, isAvailable: open && c.id === 'c1' }],
            })),
          },
        });
      }
      if (url === '/v1/students/counselors') return Promise.resolve({ data: { success: true, data: counselors } });
      if (url === '/v1/students/sessions/me') return Promise.resolve({ data: { success: true, data: [] } });
      return Promise.reject(new Error('unmocked ' + url));
    });
    renderView();

    // Any counselor: today is empty, so it points at the next free date.
    const show = await screen.findByRole('button', { name: /^Show .*June 5/ });
    click(screen.getByRole('radio', { name: 'Daniel Okafor' }));
    expect(await screen.findByText('Daniel Okafor has no open times in the next 2 weeks')).toBeInTheDocument();
    click(screen.getByRole('button', { name: 'Any counselor' }));
    expect(await screen.findByRole('button', { name: /^Show .*June 5/ })).toBeInTheDocument();
    click(screen.getByRole('button', { name: /^Show .*June 5/ }));
    expect(await screen.findByRole('button', { name: /1 counselor free/i })).toBeInTheDocument();
    expect(show).not.toBeInTheDocument();
  });

  it('lists times on the student\'s clock and books with the server\'s own UTC values', async () => {
    post.mockResolvedValue({
      data: {
        success: true,
        data: { id: 'b1', counselorId: 'c1', startTime: '2026-06-01T06:00:00.000Z', endTime: '2026-06-01T07:00:00.000Z', meetingLink: 'https://meet.jit.si/secret-room' },
      },
    });
    renderView();

    // 06:00Z is 11:30 in Kolkata, shown without any "UTC" label.
    const chip = await screen.findByRole('button', { name: /11:30.*1 counselor free/i });
    expect(screen.queryByText(/UTC/)).not.toBeInTheDocument();
    click(chip);

    // One tap on the bar, then the sheet.
    click(screen.getByRole('button', { name: 'Book' }));
    const sheet = await screen.findByRole('dialog', { name: /confirm your session/i });
    expect(post).not.toHaveBeenCalled();
    click(within(sheet).getByRole('button', { name: 'Confirm booking' }));

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith('/v1/students/sessions/book', {
      counselorId: 'c1',
      startTime: '2026-06-01T06:00:00.000Z',
      endTime: '2026-06-01T07:00:00.000Z',
    });

    // The confirmation points at My sessions rather than printing the raw link.
    expect(await screen.findByText(/join link will be in my sessions/i)).toBeInTheDocument();
    expect(screen.queryByText(/meet\.jit\.si/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /meet/i })).not.toBeInTheDocument();
  });

  it('narrowing to one counselor sends that counselor', async () => {
    post.mockResolvedValue({ data: { success: true, data: { id: 'b', counselorId: 'c2', startTime: '2026-06-01T07:00:00.000Z', endTime: '2026-06-01T08:00:00.000Z' } } });
    renderView();
    click(await screen.findByRole('radio', { name: 'Daniel Okafor' }));
    // c2 is only free at 07:00Z (12:30 IST).
    click(await screen.findByRole('button', { name: /12:30.*1 counselor free/i }));
    click(screen.getByRole('button', { name: 'Book' }));
    click(await screen.findByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toMatchObject({ counselorId: 'c2', startTime: '2026-06-01T07:00:00.000Z' });
  });

  it('with Any selected, the sheet proposes the first free counselor and lets the student switch', async () => {
    post.mockResolvedValue({ data: { success: true, data: { id: 'b', counselorId: 'c2', startTime: '2026-06-01T07:00:00.000Z', endTime: '2026-06-01T08:00:00.000Z' } } });
    renderView();
    click(await screen.findByRole('button', { name: /12:30.*2 counselors free/i }));
    click(screen.getByRole('button', { name: 'Book' }));
    const sheet = await screen.findByRole('dialog', { name: /confirm your session/i });
    expect(within(sheet).getByRole('radio', { name: /Asha Rao/ })).toHaveAttribute('aria-checked', 'true');
    click(within(sheet).getByRole('radio', { name: /Daniel Okafor/ }));
    click(within(sheet).getByRole('button', { name: 'Confirm booking' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).toMatchObject({ counselorId: 'c2', startTime: '2026-06-01T07:00:00.000Z' });
  });

  it('keeps the university-only gate: explanation instead of slots, no slot or booking requests', async () => {
    user = { id: 'u9', universityId: null, universityVerified: false };
    renderView();
    expect(await screen.findByText(/university students only for now/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /11:30/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Book' })).not.toBeInTheDocument();
    expect(get).not.toHaveBeenCalledWith(expect.stringContaining('/counselors/slots'));
    expect(post).not.toHaveBeenCalled();
    click(screen.getByRole('button', { name: /sign up for the newsletter/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
