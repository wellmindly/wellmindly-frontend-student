import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import { ResultView } from '../components/discover/ResultView';
import { TESTS } from '../components/discover/types';
import { THUMB_RATING } from '../components/discover/FeedbackForm';

const post = vi.fn();
vi.mock('../services/api', () => ({
  // "Your summary" is covered in resultInsight.test.tsx; here it is simply absent.
  default: {
    post: (url: string, ...a: unknown[]) =>
      url.endsWith('/insight') ? Promise.resolve({ data: { available: false } }) : post(url, ...a),
    get: vi.fn(),
  },
  apiErrorMessage: vi.fn(),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));

const emotional = Object.values(TESTS).find((t) => t.title === 'Emotional check-in')!;
const strengths = TESTS.strengths;

function view(opts: { low?: boolean; resultId?: string | null } = {}) {
  const scores = Object.fromEntries((emotional.items ?? []).map((i) => [i.d, opts.low ? 5 : 80]));
  const onOpen = vi.fn();
  const goTo = vi.fn();
  render(
    <MemoryRouter>
      <ResultView
        cur={emotional}
        data={{ resultId: opts.resultId === undefined ? 'r-1' : opts.resultId, kind: 'checkin', scores, total: opts.low ? 6 : 26 }}
        accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={goTo} onComingSoonClick={onOpen}
      />
    </MemoryRouter>,
  );
  return { onOpen, goTo };
}

beforeEach(() => post.mockReset().mockResolvedValue({ data: {} }));

describe('result screen', () => {
  it('leads with Done, keeps Save as PDF below the sections, with no survey', () => {
    view();
    const done = screen.getByRole('button', { name: 'Done' });
    const save = screen.getByRole('button', { name: /save as pdf/i });
    const sections = screen.getByRole('button', { name: 'Your dimensions' });
    // DOCUMENT_POSITION_FOLLOWING (4): the second node comes after the first.
    expect(done.compareDocumentPosition(sections) & 4).toBeTruthy();
    expect(sections.compareDocumentPosition(save) & 4).toBeTruthy();
    expect(done.className).toMatch(/bg-plum-500/); // primary
    expect(screen.queryByRole('button', { name: /^save pdf$/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/tell us the truth/i)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
  });

  it('check-ins have no share card, so there is no Share card button', () => {
    view();
    expect(screen.queryByRole('button', { name: 'Share card' })).not.toBeInTheDocument();
  });

  it('a mood snapshot has no PDF at all', () => {
    const mood = TESTS.mood;
    render(
      <MemoryRouter>
        <ResultView
          cur={mood}
          data={{ resultId: 'r-2', kind: 'picture', pictureOption: mood.options![0] }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pdf/i })).not.toBeInTheDocument();
  });

  it('opens the ranking and "What stood out" by default, and keeps the rest collapsed until opened', () => {
    view({ low: true });
    expect(screen.getByRole('button', { name: 'Your dimensions' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'What stood out' })).toHaveAttribute('aria-expanded', 'true');
    const tip = screen.getByRole('button', { name: 'Try this next' });
    expect(tip).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(tip);
    expect(tip).toHaveAttribute('aria-expanded', 'true');
  });

  it('offers exactly one next step', () => {
    const { onOpen } = view();
    expect(screen.queryByText('TalkMindly')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /WriteMindly/ }));
    expect(onOpen).toHaveBeenCalledWith('writemindly');
  });

  it('leads with a counselor, and still links to helplines, on a lowest-band result', () => {
    const { onOpen } = view({ low: true });
    expect(screen.getByRole('link', { name: /free helplines are here/i })).toHaveAttribute('href', '/crisis');
    fireEvent.click(screen.getByRole('button', { name: /talk to a counselor/i }));
    expect(onOpen).toHaveBeenCalledWith('sessionbooking');
  });

  it('shows strengths-style results with the ranking open', () => {
    render(
      <MemoryRouter>
        <ResultView cur={strengths} data={{ kind: 'strengths', top: ['Curiosity'], scores: { Curiosity: 90, Humour: 40 } }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Your 12 strengths' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('a shareable result leads with Share card, which opens the card row', () => {
    Element.prototype.scrollIntoView = vi.fn();
    render(
      <MemoryRouter>
        <ResultView cur={strengths} data={{ kind: 'strengths', top: ['Curiosity', 'Humour'], scores: { Curiosity: 90, Humour: 40 } }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} />
      </MemoryRouter>,
    );
    const share = screen.getByRole('button', { name: 'Share card' });
    const done = screen.getByRole('button', { name: 'Done' });
    expect(share.compareDocumentPosition(done) & 4).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Your card' })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(share);
    expect(screen.getByRole('button', { name: 'Your card' })).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('Was this helpful?', () => {
  it('thumbs up sends the top rating and nothing else', async () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: /yes, helpful/i }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith('/quizzes/r-1/feedback', { rating: THUMB_RATING.up });
    expect(THUMB_RATING.up).toBe(5);
  });

  it('thumbs down sends the lowest rating; an optional comment re-sends it with the text', async () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: /not helpful/i }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/quizzes/r-1/feedback', { rating: 1 }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Too generic' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post).toHaveBeenLastCalledWith('/quizzes/r-1/feedback', { rating: 1, comments: 'Too generic' });
    expect(await screen.findByText(/thank you/i)).toBeInTheDocument();
  });

  it('rolls the thumb back and says so when sending fails', async () => {
    post.mockRejectedValueOnce(new Error('offline'));
    view();
    const up = screen.getByRole('button', { name: /yes, helpful/i });
    fireEvent.click(up);
    await waitFor(() => expect(screen.getByText(/couldn.t send that/i)).toBeInTheDocument());
    expect(up).toHaveAttribute('aria-pressed', 'false');
  });

  it('is absent when the result was not saved', () => {
    view({ resultId: null });
    expect(screen.queryByText('Was this helpful?')).not.toBeInTheDocument();
  });
});
