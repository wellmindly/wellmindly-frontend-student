import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MySessionsList } from '../components/booking/MySessionsList';
import { NextStep } from '../components/dashboard/overview/NextStep';
import type { LatestResult } from '../types/student';

const T0 = new Date('2026-06-01T10:00:00Z').getTime();
const min = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

function sessionAt(startOffsetMin: number, durationMin = 50) {
  return {
    id: 's1',
    status: 'CONFIRMED',
    startTime: new Date(T0 + startOffsetMin * min).toISOString(),
    endTime: new Date(T0 + (startOffsetMin + durationMin) * min).toISOString(),
    meetingLink: 'https://meet.example/room',
    counselor: { user: { firstName: 'Asha', lastName: 'Rao' } },
  };
}

function renderList(s: ReturnType<typeof sessionAt>) {
  return render(
    <MySessionsList
      loadingMySessions={false}
      mySessions={[s]}
      onOpenFeedback={() => {}}
      onOpenCancel={() => {}}
      cancelStatusMessage={null}
      onBook={() => {}}
    />,
  );
}

describe('MySessionsList follows the clock', () => {
  it('opens the join link without a re-render from elsewhere', () => {
    renderList(sessionAt(15));
    expect(screen.queryByText('Join')).not.toBeInTheDocument();
    // A real button from the start, disabled and saying when it opens.
    expect(screen.getByRole('button', { name: /^Join at / })).toBeDisabled();
    act(() => { vi.advanceTimersByTime(6 * min); });
    expect(screen.getByText('Join')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Join at / })).not.toBeInTheDocument();
  });

  it('swaps Join for Rate session once the session is over', () => {
    renderList(sessionAt(-20));
    expect(screen.getByText('Join')).toBeInTheDocument();
    expect(screen.queryByText('Rate session')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(40 * min); });
    expect(screen.getByText('Rate session')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(30 * min); });
    expect(screen.queryByText('Join')).not.toBeInTheDocument();
  });
});

describe('MySessionsList without a meeting link', () => {
  it.each([null, ''])('shows "Link not ready yet" instead of a Join link when meetingLink is %j', (link) => {
    renderList({ ...sessionAt(5), meetingLink: link as unknown as string });
    expect(screen.getByText('Link not ready yet')).toBeInTheDocument();
    expect(screen.queryByText('Join')).not.toBeInTheDocument();
    // No meeting link of any kind (the late-cancel support mailto is the only link).
    expect(screen.queryAllByRole('link').filter((l) => !l.getAttribute('href')?.startsWith('mailto:'))).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /^Join at / })).not.toBeInTheDocument();
  });

  it('keeps the disabled "Join at" button before the window opens', () => {
    renderList({ ...sessionAt(60), meetingLink: null as unknown as string });
    expect(screen.queryByText('Link not ready yet')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Join at / })).toBeDisabled();
  });
});

describe('NextStep follows the clock', () => {
  const result = (daysAgo: number): LatestResult => ({
    score: 20, maxScore: 30, classification: 'ok', aiFeedback: null, answers: null,
    date: new Date(T0 - daysAgo * 864e5).toISOString(), quizTitle: 'Check-in',
  });
  const props = { dailyMood: 3, onStartScreening: () => {}, onBookSession: () => {} };

  it('shows nothing for a recent result, suggests a fresh check-in after 14 days pass', () => {
    const { container } = render(<NextStep {...props} latestResult={result(13.99)} />);
    expect(container).toBeEmptyDOMElement();
    act(() => { vi.advanceTimersByTime(30 * min); });
    expect(screen.getByText(/time for a fresh two-week check-in/i)).toBeInTheDocument();
  });

  it('prompts for a first check-in when there is no result', () => {
    render(<NextStep {...props} latestResult={null} />);
    expect(screen.getByText(/take the two-week check-in/i)).toBeInTheDocument();
  });
});
