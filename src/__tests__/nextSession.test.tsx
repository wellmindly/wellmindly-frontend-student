(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Asia/Kolkata';

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import { canJoinSession, isUpcomingSession, pickNextSession } from '../components/booking/upcoming';
import { NextSessionCard } from '../components/dashboard/overview/NextSessionCard';
import { CounselorBookingView } from '../components/booking/CounselorBookingView';
import type { BookedSession } from '../components/booking/types';

const get = vi.fn();
const post = vi.fn();
vi.mock('../services/api', () => ({
  default: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', universityId: 'uni1' } }) }));

const NOW = new Date('2026-06-01T04:00:00Z').getTime();
const at = (mins: number) => new Date(NOW + mins * 60_000).toISOString();
const session = (over: Partial<BookedSession> = {}): BookedSession => ({
  id: 's1',
  status: 'CONFIRMED',
  startTime: at(120),
  endTime: at(180),
  meetingLink: 'https://meet.jit.si/room',
  counselor: { user: { firstName: 'Asha', lastName: 'Rao' } },
  ...over,
});

describe('next-session rules', () => {
  it('counts confirmed and pending sessions that are not over', () => {
    expect(isUpcomingSession(session(), NOW)).toBe(true);
    expect(isUpcomingSession(session({ status: 'PENDING' }), NOW)).toBe(true);
    expect(isUpcomingSession(session({ status: 'CANCELLED_BY_STUDENT' }), NOW)).toBe(false);
    expect(isUpcomingSession(session({ status: 'COMPLETED' }), NOW)).toBe(false);
    expect(isUpcomingSession(session({ startTime: at(-300), endTime: at(-240) }), NOW)).toBe(false);
  });

  it('picks the soonest', () => {
    const later = session({ id: 'later', startTime: at(600), endTime: at(660) });
    const sooner = session({ id: 'sooner', startTime: at(60), endTime: at(120) });
    expect(pickNextSession([later, sooner], NOW)?.id).toBe('sooner');
    expect(pickNextSession([], NOW)).toBeNull();
  });

  it('opens Join 10 minutes early, needs a link, and closes half an hour after the end', () => {
    expect(canJoinSession(session({ startTime: at(11), endTime: at(71) }), NOW)).toBe(false);
    expect(canJoinSession(session({ startTime: at(9), endTime: at(69) }), NOW)).toBe(true);
    expect(canJoinSession(session({ startTime: at(9), endTime: at(69), meetingLink: '' }), NOW)).toBe(false);
    expect(canJoinSession(session({ startTime: at(9), endTime: at(69), status: 'PENDING' }), NOW)).toBe(false);
    expect(canJoinSession(session({ startTime: at(-80), endTime: at(-20) }), NOW)).toBe(true);
    expect(canJoinSession(session({ startTime: at(-100), endTime: at(-40) }), NOW)).toBe(false);
  });
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  get.mockReset();
  post.mockReset();
});
afterEach(() => vi.useRealTimers());

const sessionsRoute = (list: BookedSession[]) =>
  get.mockImplementation((url: string) => {
    if (url === '/v1/students/sessions/me') return Promise.resolve({ data: { success: true, data: list } });
    if (url === '/v1/students/counselors') return Promise.resolve({ data: { success: true, data: [] } });
    if (url.startsWith('/v1/students/counselors/slots')) return Promise.resolve({ data: { success: true, data: [] } });
    return Promise.reject(new Error('unmocked ' + url));
  });

describe('NextSessionCard', () => {
  it('shows the counselor first name and local time, and opens Sessions', async () => {
    sessionsRoute([session()]);
    const open = vi.fn();
    render(<NextSessionCard onOpenSessions={open} />);
    // 06:00Z is 11:30 IST.
    const card = await screen.findByRole('button', { name: /next session.*11:30.*with Asha/i });
    expect(card).not.toHaveTextContent('Rao');
    expect(screen.queryByRole('link', { name: /join/i })).not.toBeInTheDocument();
    fireEvent.click(card);
    expect(open).toHaveBeenCalled();
  });

  it('shows Join only near the start, using the backend link', async () => {
    sessionsRoute([session({ startTime: at(5), endTime: at(65) })]);
    render(<NextSessionCard onOpenSessions={() => {}} />);
    const join = await screen.findByRole('link', { name: /join/i });
    expect(join).toHaveAttribute('href', 'https://meet.jit.si/room');
  });

  it('says it is waiting for confirmation while pending, with no Join', async () => {
    sessionsRoute([session({ status: 'PENDING', startTime: at(5), endTime: at(65) })]);
    render(<NextSessionCard onOpenSessions={() => {}} />);
    expect(await screen.findByText(/waiting for confirmation/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /join/i })).not.toBeInTheDocument();
  });

  it('renders nothing with no upcoming session, or when the request fails', async () => {
    sessionsRoute([session({ status: 'CANCELLED_BY_STUDENT' }), session({ id: 'old', startTime: at(-500), endTime: at(-440) })]);
    const { container, unmount } = render(<NextSessionCard onOpenSessions={() => {}} />);
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
    unmount();

    get.mockReset();
    get.mockRejectedValue(new Error('offline'));
    const again = render(<NextSessionCard onOpenSessions={() => {}} />);
    await vi.waitFor(() => expect(get).toHaveBeenCalled());
    await Promise.resolve();
    expect(again.container).toBeEmptyDOMElement();
  });
});

const renderView = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <CounselorBookingView />
    </MemoryRouter>,
  );

describe('Sessions tab default', () => {
  it('opens on My sessions when a session is upcoming', async () => {
    sessionsRoute([session()]);
    renderView();
    expect(await screen.findByRole('heading', { name: 'Upcoming' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /my sessions/i })).toHaveAttribute('aria-selected', 'true');
    // The list was fetched once, not again for the tab change.
    expect(get.mock.calls.filter((c) => c[0] === '/v1/students/sessions/me')).toHaveLength(1);
  });

  it('opens on Book when nothing is upcoming', async () => {
    sessionsRoute([session({ status: 'COMPLETED', startTime: at(-500), endTime: at(-440) })]);
    renderView();
    expect(await screen.findByRole('tab', { name: /^book/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('stays on Book for a coach deep link even with a session booked', async () => {
    sessionsRoute([session()]);
    renderView('/?counselor=c9');
    expect(await screen.findByRole('tab', { name: /^book/i })).toHaveAttribute('aria-selected', 'true');
  });
});
