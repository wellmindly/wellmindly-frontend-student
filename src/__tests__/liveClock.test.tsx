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
      formatSessionDateTime={(iso) => iso}
    />,
  );
}

describe('MySessionsList follows the clock', () => {
  it('opens the join link without a re-render from elsewhere', () => {
    renderList(sessionAt(15));
    expect(screen.queryByText('Join Meeting')).not.toBeInTheDocument();
    expect(screen.getByText(/join link opens 10 minutes before/i)).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(6 * min); });
    expect(screen.getByText('Join Meeting')).toBeInTheDocument();
  });

  it('swaps Join for Give Feedback once the session is over', () => {
    renderList(sessionAt(-20));
    expect(screen.getByText('Join Meeting')).toBeInTheDocument();
    expect(screen.queryByText('Give Feedback')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(40 * min); });
    expect(screen.getByText('Give Feedback')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(30 * min); });
    expect(screen.queryByText('Join Meeting')).not.toBeInTheDocument();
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
    expect(screen.getByText(/time for a fresh check-in/i)).toBeInTheDocument();
  });

  it('prompts for a first check-in when there is no result', () => {
    render(<NextStep {...props} latestResult={null} />);
    expect(screen.getByText(/take the 2-minute check-in/i)).toBeInTheDocument();
  });
});
