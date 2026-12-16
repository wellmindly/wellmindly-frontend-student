(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Asia/Kolkata';

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import { BookingSuccessModal } from '../components/booking/BookingSuccessModal';
import { MySessionsList } from '../components/booking/MySessionsList';
import { CounselorBookingView } from '../components/booking/CounselorBookingView';
import { isCancelledSession } from '../components/booking/upcoming';
import { NextSessionCard } from '../components/dashboard/overview/NextSessionCard';
import { OverviewTab } from '../components/dashboard/OverviewTab';
import { pickNextAction } from '../components/dashboard/overview/NextStep';
import { rememberNextSession } from '../lib/nextSessionHint';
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
  counselor: { user: { firstName: 'QA', lastName: 'Counselor' } },
  ...over,
});

const sessionsRoute = (list: BookedSession[]) =>
  get.mockImplementation((url: string) => {
    if (url === '/v1/students/sessions/me') return Promise.resolve({ data: { success: true, data: list } });
    if (url === '/v1/students/counselors') return Promise.resolve({ data: { success: true, data: [] } });
    if (url.startsWith('/v1/students/counselors/slots')) return Promise.resolve({ data: { success: true, data: [] } });
    return Promise.reject(new Error('unmocked ' + url));
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  get.mockReset();
  post.mockReset();
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe('booking confirmation copy', () => {
  it('points to My sessions and does not promise the email has already gone', () => {
    render(
      <BookingSuccessModal
        bookingSuccess={{ counselorId: 'c1', startTime: at(600), endTime: at(660) }}
        counselors={[]}
        selectedCounselor={null}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("Booked. You'll find it in My sessions, and we'll email the details.")).toBeInTheDocument();
    expect(screen.queryByText(/on its way to your inbox/i)).toBeNull();
  });
});

describe('My sessions count', () => {
  it('treats both cancelled statuses as cancelled, and nothing else', () => {
    expect(isCancelledSession(session({ status: 'CANCELLED_BY_STUDENT' }))).toBe(true);
    expect(isCancelledSession(session({ status: 'CANCELLED_BY_COUNSELOR' }))).toBe(true);
    expect(isCancelledSession(session({ status: 'CONFIRMED' }))).toBe(false);
    expect(isCancelledSession(session({ status: 'COMPLETED' }))).toBe(false);
  });

  it('leaves cancelled sessions out of the tab count', async () => {
    sessionsRoute([
      session({ id: 'a' }),
      session({ id: 'b', status: 'COMPLETED', startTime: at(-500), endTime: at(-440) }),
      session({ id: 'c', status: 'CANCELLED_BY_STUDENT', startTime: at(300), endTime: at(360) }),
      session({ id: 'd', status: 'CANCELLED_BY_COUNSELOR', startTime: at(400), endTime: at(460) }),
    ]);
    render(
      <MemoryRouter>
        <CounselorBookingView />
      </MemoryRouter>,
    );
    const tab = await screen.findByRole('tab', { name: /my sessions/i });
    await waitFor(() => expect(tab).toHaveTextContent(/My sessions\s*2$/));
  });
});

describe('late cancel', () => {
  it('gives a next step that exists: the support inbox', () => {
    render(
      <MySessionsList
        loadingMySessions={false}
        mySessions={[session({ startTime: at(20), endTime: at(80) })]}
        onOpenFeedback={() => {}}
        onOpenCancel={() => {}}
        cancelStatusMessage={null}
        onBook={() => {}}
      />,
    );
    expect(screen.getByText(/Too close to cancel online\. Contact support at/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Info@wellmindly.com' });
    expect(link).toHaveAttribute('href', 'mailto:Info@wellmindly.com');
    // The session email carries no counselor address, so the copy must not send students there.
    expect(screen.queryByText(/session email/i)).toBeNull();
  });
});

describe('full counselor names', () => {
  it('the Home card names the counselor in full, not "with QA"', async () => {
    sessionsRoute([session()]);
    render(<NextSessionCard onOpenSessions={() => {}} />);
    expect(await screen.findByRole('button', { name: /with QA Counselor/ })).toBeInTheDocument();
  });
});

describe('Home booking prompt with a session booked', () => {
  const baseProps = {
    greeting: 'Good morning',
    firstName: 'Alice',
    dailyMood: 2 as number | null,
    resultsData: null,
    onDailyCheckin: vi.fn(),
    onRequestCheckin: vi.fn(),
    onViewAssessments: vi.fn(),
    onStartScreening: vi.fn(),
    onBookSession: vi.fn(),
    onOpenSessions: vi.fn(),
  };
  const shelf = { onOpenTalk: vi.fn(), onStartQuiz: vi.fn() };
  const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

  it('pickNextAction keeps the low-day card when one is booked, pointing to the session', () => {
    const booked = pickNextAction(1, null, NOW, true);
    expect(booked).toMatchObject({ kind: 'talk', booked: true, cta: 'See your session' });
    expect(booked?.support).not.toMatch(/pick a time/i);
    expect(pickNextAction(1, null, NOW, false)?.cta).toBe('Book a session');
  });

  it('with a session booked on a low day: no booking button, the card and its Crisis helplines link stay', async () => {
    sessionsRoute([session()]);
    const onOpenSessions = vi.fn();
    wrap(<OverviewTab {...baseProps} onOpenSessions={onOpenSessions} />);
    expect(await screen.findByRole('button', { name: /next session/i })).toBeInTheDocument();
    const see = await screen.findByRole('button', { name: 'See your session' });
    expect(screen.queryByRole('button', { name: 'Book a session' })).toBeNull();
    expect(screen.getByText('Want to talk it through?')).toBeInTheDocument();
    // Desktop Home has no Help pill: this link is the one to /crisis in the content.
    expect(screen.getByRole('link', { name: 'Crisis helplines' })).toHaveAttribute('href', '/crisis');
    expect(screen.getByRole('link', { name: 'See helplines' })).toBeInTheDocument();
    see.click();
    expect(onOpenSessions).toHaveBeenCalled();
    expect(baseProps.onBookSession).not.toHaveBeenCalled();
  });

  it('a stale hint with a failed load falls back to offering booking', async () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u1' }));
    rememberNextSession(true);
    get.mockRejectedValue(new Error('offline'));
    wrap(<OverviewTab {...baseProps} />);
    expect(await screen.findByRole('button', { name: 'Book a session' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Crisis helplines' })).toBeInTheDocument();
  });

  it('still offers it when nothing is booked (a cancelled one does not count)', async () => {
    sessionsRoute([session({ status: 'CANCELLED_BY_STUDENT' })]);
    wrap(<OverviewTab {...baseProps} />);
    expect(await screen.findByText('Want to talk it through?')).toBeInTheDocument();
  });

  it('does not flash the booking button before the list answers when the last load had a session', () => {
    localStorage.setItem('user', JSON.stringify({ id: 'u1' }));
    rememberNextSession(true);
    get.mockImplementation(() => new Promise(() => {}));
    wrap(<OverviewTab {...baseProps} />);
    expect(screen.queryByRole('button', { name: 'Book a session' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Crisis helplines' })).toBeInTheDocument();
  });

  it('drops the shelf\'s "Talk to a counselor" row too', async () => {
    sessionsRoute([session()]);
    wrap(<OverviewTab {...baseProps} dailyMood={3} historicalCheckins={[]} shelf={shelf} />);
    expect(await screen.findByRole('button', { name: /next session/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Talk to a counselor')).toBeNull());
  });
});
