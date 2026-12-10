import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import { ResultView } from '../components/discover/ResultView';
import { TESTS } from '../components/discover/types';
import { clearResultInsightCache } from '../lib/resultInsight';

const post = vi.fn();
vi.mock('../services/api', () => ({
  default: { post: (...a: unknown[]) => post(...a), get: vi.fn() },
  apiErrorMessage: vi.fn(),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));
const downloadPdf = vi.fn().mockResolvedValue(undefined);
vi.mock('../components/discover/assessmentPdf', () => ({ downloadAssessmentPdf: (...a: unknown[]) => downloadPdf(...a) }));

const SUMMARY = 'You lead with curiosity and a steady wish to help. Humour gets less of your attention right now. This week, tell one friend something funny from class.';
const GOOD = { data: { available: true, summary: SUMMARY, noticing: ['Curiosity and kindness sit together.', 'Humour is lower.'] } };

const insightCalls = () => post.mock.calls.filter((c) => String(c[0]).endsWith('/insight'));

function strengths(resultId: string | null = 'r-1') {
  render(
    <MemoryRouter>
      <ResultView
        cur={TESTS.strengths}
        curId="strengths"
        data={{ resultId, kind: 'strengths', top: ['Curiosity', 'Kindness'], scores: { Curiosity: 90, Kindness: 80, Humour: 20 } }}
        accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}}
      />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  post.mockReset();
  downloadPdf.mockClear();
  clearResultInsightCache();
});

describe('Your summary', () => {
  it('shows a skeleton, then the paragraph, the two lines and the AI note', async () => {
    let resolve!: (v: unknown) => void;
    post.mockReturnValue(new Promise((r) => (resolve = r)));
    strengths();
    expect(screen.getByRole('status', { name: /writing your summary/i })).toBeInTheDocument();
    expect(screen.getByText(/written by ai from your answers/i)).toBeInTheDocument();
    resolve(GOOD);
    expect(await screen.findByText(SUMMARY)).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: /writing your summary/i })).not.toBeInTheDocument();
    expect(screen.getByText('Humour is lower.')).toBeInTheDocument();
    expect(screen.getByText(/a reflection, not a diagnosis/i)).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/quizzes/r-1/insight', undefined, expect.objectContaining({ timeout: expect.any(Number) }));
  });

  it('sits above "What stood out"', async () => {
    post.mockResolvedValue(GOOD);
    render(
      <MemoryRouter>
        <ResultView
          cur={TESTS.strengths} curId="strengths"
          data={{ resultId: 'r-9', kind: 'strengths', top: ['Curiosity'], scores: { Curiosity: 90, Humour: 20 }, aiFeedback: { headline: 'h', narrative: 'n', tip: 't', insights: ['one'] } }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}}
        />
      </MemoryRouter>,
    );
    const summary = await screen.findByText('Your summary');
    const stood = screen.getByRole('button', { name: 'What stood out' });
    expect(summary.compareDocumentPosition(stood) & 4).toBeTruthy();
  });

  it.each([
    ['503 unavailable', () => Promise.reject({ response: { status: 503, data: { unavailable: true } } })],
    ['404 (server without the route)', () => Promise.reject({ response: { status: 404 } })],
    ['network error', () => Promise.reject(new Error('Network Error'))],
    ['available: false', () => Promise.resolve({ data: { available: false, reason: 'support' } })],
    ['empty body', () => Promise.resolve({ data: {} })],
  ])('hides the whole section on %s', async (_n, reply) => {
    post.mockImplementation(reply);
    strengths();
    await waitFor(() => expect(insightCalls()).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Your summary')).not.toBeInTheDocument());
    expect(screen.queryByText(/written by ai/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('status', { name: /writing your summary/i })).not.toBeInTheDocument();
  });

  it('asks nothing for an unsaved result', () => {
    strengths(null);
    expect(post).not.toHaveBeenCalled();
    expect(screen.queryByText('Your summary')).not.toBeInTheDocument();
  });

  it('asks nothing for the mood picture', () => {
    render(
      <MemoryRouter>
        <ResultView cur={TESTS.mood} curId="mood" data={{ resultId: 'r-2', kind: 'picture', pictureOption: TESTS.mood.options![3] }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} />
      </MemoryRouter>,
    );
    expect(insightCalls()).toHaveLength(0);
  });

  it('asks nothing for a check-in that leads with support, and keeps the support block', () => {
    const scores = Object.fromEntries((TESTS.checkin.items ?? []).map((i) => [i.d, 5]));
    render(
      <MemoryRouter>
        <ResultView cur={TESTS.checkin} curId="checkin" data={{ resultId: 'r-3', kind: 'checkin', scores, total: 6 }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} />
      </MemoryRouter>,
    );
    expect(insightCalls()).toHaveLength(0);
    expect(screen.getByRole('link', { name: /free helplines are here/i })).toHaveAttribute('href', '/crisis');
    expect(screen.queryByText('Your summary')).not.toBeInTheDocument();
  });

  it('asks only once per result however often the page re-renders', async () => {
    post.mockResolvedValue(GOOD);
    strengths('r-once');
    await screen.findByText(SUMMARY);
    strengths('r-once');
    await waitFor(() => expect(screen.getAllByText(SUMMARY)).toHaveLength(2));
    expect(insightCalls()).toHaveLength(1);
  });

  it('puts the summary in the PDF when there is one, and nothing when there is not', async () => {
    post.mockResolvedValue(GOOD);
    strengths();
    await screen.findByText(SUMMARY);
    fireEvent.click(screen.getByRole('button', { name: /save (as )?pdf/i }));
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledTimes(1));
    expect(downloadPdf.mock.calls[0][0]).toMatchObject({ aiSummary: SUMMARY, aiNoticing: ['Curiosity and kindness sit together.', 'Humour is lower.'] });
  });

  it('leaves the PDF as it was when the summary failed', async () => {
    post.mockRejectedValue({ response: { status: 503 } });
    strengths('r-fail');
    await waitFor(() => expect(insightCalls()).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: /save (as )?pdf/i }));
    await waitFor(() => expect(downloadPdf).toHaveBeenCalledTimes(1));
    expect(downloadPdf.mock.calls[0][0].aiSummary).toBeUndefined();
  });
});
