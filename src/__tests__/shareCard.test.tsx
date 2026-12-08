import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import { TESTS } from '../components/discover/types';
import { ResultView } from '../components/discover/ResultView';
import {
  drawShareCard,
  isShareableResult,
  shareCardImage,
  shareFileNameFor,
  shareTextFor,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_WIDTH,
  SHARE_SITE,
} from '../lib/shareCard';
import type { ShareCardSpec } from '../lib/shareCard';

const track = vi.fn();
vi.mock('../lib/analytics', () => ({ trackEvent: (...a: unknown[]) => track(...a) }));
vi.mock('../services/api', () => ({
  default: { post: vi.fn().mockResolvedValue({ data: {} }), get: vi.fn() },
  apiErrorMessage: vi.fn(),
}));

let native = false;
vi.mock('../lib/native', () => ({
  isNativeApp: () => native,
  getNativePlatform: () => 'web',
  hapticTap: () => {},
  hapticSuccess: () => {},
}));
const writeFile = vi.fn();
const deleteFile = vi.fn();
const nativeShare = vi.fn();
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: (...a: unknown[]) => writeFile(...a), deleteFile: (...a: unknown[]) => deleteFile(...a) },
  Directory: { Cache: 'CACHE' },
}));
vi.mock('@capacitor/share', () => ({ Share: { share: (...a: unknown[]) => nativeShare(...a) } }));

/** The result `kind` each Discover quiz produces (useDashboard.scoreAndSubmit). */
const RESULT_KIND: Record<string, string> = {
  phq9: 'phq9',
  checkin: 'checkin',
  mood: 'picture',
  strengths: 'strengths',
  bigfive: 'bigfive',
  values: 'values',
  strengthshadow: 'type',
};

// The Web Share members are optional in some browsers; tests add and remove them.
const nav = navigator as unknown as { share?: unknown; canShare?: unknown };

const spec: ShareCardSpec = {
  label: 'My signature strengths',
  lines: ['Curiosity', 'Kindness', 'Hope', 'Humour', 'Bravery'],
  footer: 'WellMindly · Discover',
};

/** A canvas 2D context that records the text it is asked to draw. */
function recordingContext() {
  const texts: string[] = [];
  const stops: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_t: object, prop: string | symbol) => {
        if (prop === 'fillText') return (t: string) => texts.push(t);
        if (prop === 'measureText') return (t: string) => ({ width: t.length * 10 });
        if (prop === 'createLinearGradient') return () => ({ addColorStop: (_o: number, c: string) => stops.push(c) });
        return () => {};
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, texts, stops };
}

describe('which results can be shared', () => {
  it('offers Share only on strengths, values and personality-style quizzes', () => {
    const shareable = Object.entries(TESTS)
      .filter(([id, t]) => isShareableResult(t, RESULT_KIND[id]))
      .map(([id]) => id)
      .sort();
    expect(shareable).toEqual(['bigfive', 'strengths', 'strengthshadow', 'values']);
  });

  it('never offers it on the check-ins or the mood picture, whatever kind the layout reports', () => {
    for (const id of ['phq9', 'checkin', 'mood']) {
      for (const kind of ['strengths', 'values', 'type', 'bigfive', 'phq9', 'checkin', 'picture']) {
        expect(isShareableResult(TESTS[id], kind), `${id}/${kind}`).toBe(false);
      }
    }
  });

  it('knows the old stored title of the wellbeing check-in too', () => {
    expect(isShareableResult({ title: 'PHQ-9 screening' }, 'strengths')).toBe(false);
    expect(isShareableResult({ title: 'Emotional check-in' }, 'strengths')).toBe(false);
  });
});

describe('the picture', () => {
  it('draws only the card text and the site, at 1080 x 1350', () => {
    const { ctx, texts, stops } = recordingContext();
    const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement;
    drawShareCard(canvas, spec, { from: 'rgb(220, 138, 11)', to: 'rgb(146, 81, 13)' });
    expect(canvas.width).toBe(SHARE_CARD_WIDTH);
    expect(canvas.height).toBe(SHARE_CARD_HEIGHT);
    expect(SHARE_CARD_WIDTH / SHARE_CARD_HEIGHT).toBeCloseTo(0.8);
    expect(stops).toEqual(['rgb(220, 138, 11)', 'rgb(146, 81, 13)']);
    expect(texts.sort()).toEqual(
      ['WellMindly', 'MY SIGNATURE STRENGTHS', '1', '2', '3', '4', '5', ...(spec.lines ?? []), 'WELLMINDLY · DISCOVER', SHARE_SITE].sort(),
    );
  });

  it('draws a big headline card (archetype) as wrapped lines', () => {
    const { ctx, texts } = recordingContext();
    const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement;
    drawShareCard(canvas, { label: 'My core strength', headline: 'The Peacemaker', footer: 'x · WellMindly' }, { from: 'a', to: 'b' });
    expect(texts).toContain('The Peacemaker');
    expect(texts).toContain('MY CORE STRENGTH');
  });

  it('names the file and the share text from the card title only', () => {
    expect(shareTextFor(spec)).toBe('My signature strengths on WellMindly');
    expect(shareFileNameFor(spec)).toBe('wellmindly-my-signature-strengths.png');
  });
});

describe('sharing', () => {
  const blob = new Blob(['png'], { type: 'image/png' });
  const original = { share: navigator.share, canShare: navigator.canShare };

  beforeEach(() => {
    native = false;
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    Object.assign(navigator, original);
    if (!original.share) delete nav.share;
    if (!original.canShare) delete nav.canShare;
  });

  it('shares the file through the system sheet when the device takes files', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share, canShare: () => true });
    const r = await shareCardImage(blob, spec);
    expect(r).toEqual({ outcome: 'shared', method: 'web_share' });
    const arg = share.mock.calls[0][0];
    expect(arg.files).toHaveLength(1);
    expect(arg.files[0].name).toBe('wellmindly-my-signature-strengths.png');
    expect(arg.files[0].type).toBe('image/png');
    expect(arg.text).toBe('My signature strengths on WellMindly');
    expect(Object.keys(arg).sort()).toEqual(['files', 'text', 'title']);
  });

  it('closing the share sheet is not an error and does not download', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    Object.assign(navigator, { share: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')), canShare: () => true });
    const r = await shareCardImage(blob, spec);
    expect(r.outcome).toBe('cancelled');
    expect(click).not.toHaveBeenCalled();
    click.mockRestore();
  });

  it('downloads when the browser has no share sheet for files', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    Object.assign(navigator, { share: vi.fn(), canShare: () => false });
    const r = await shareCardImage(blob, spec);
    expect(r).toEqual({ outcome: 'saved', method: 'download' });
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });

  it('downloads when the browser has no Web Share API at all', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    delete nav.share;
    delete nav.canShare;
    const r = await shareCardImage(blob, spec);
    expect(r.method).toBe('download');
    click.mockRestore();
  });

  it('uses the installed Capacitor Filesystem and Share plugins in the app', async () => {
    native = true;
    writeFile.mockResolvedValue({ uri: 'file:///cache/wellmindly-my-signature-strengths.png' });
    nativeShare.mockResolvedValue({});
    deleteFile.mockResolvedValue({});
    const r = await shareCardImage(blob, spec);
    expect(r).toEqual({ outcome: 'shared', method: 'native' });
    expect(deleteFile).toHaveBeenCalledWith({ path: 'wellmindly-my-signature-strengths.png', directory: 'CACHE' });
    expect(writeFile.mock.calls[0][0].path).toBe('wellmindly-my-signature-strengths.png');
    expect(nativeShare.mock.calls[0][0]).toMatchObject({
      text: 'My signature strengths on WellMindly',
      url: 'file:///cache/wellmindly-my-signature-strengths.png',
    });
  });

  it('falls back to the web path if the native plugin fails', async () => {
    native = true;
    writeFile.mockRejectedValue(new Error('plugin missing'));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    delete nav.share;
    const r = await shareCardImage(blob, spec);
    expect(r.method).toBe('download');
    click.mockRestore();
    err.mockRestore();
  });
});

describe('the Share button on the result page', () => {
  const original = { share: navigator.share, canShare: navigator.canShare };
  afterEach(() => {
    Object.assign(navigator, original);
    if (!original.share) delete nav.share;
    if (!original.canShare) delete nav.canShare;
  });
  beforeEach(() => {
    native = false;
    track.mockClear();
    // jsdom has no canvas: hand back a small recording one.
    const { ctx } = recordingContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['png'], { type: 'image/png' })));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });

  function strengthsView() {
    render(
      <MemoryRouter>
        <ResultView
          cur={TESTS.strengths}
          curId="strengths"
          data={{ kind: 'strengths', top: ['Curiosity', 'Kindness'], scores: { Curiosity: 90, Kindness: 80, Humour: 20 } }}
          accent="rgb(220, 138, 11)" accentTo="rgb(146, 81, 13)" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Your card' }));
  }

  it('offers "Save image" where there is no share sheet, and tracks it', async () => {
    delete nav.share;
    delete nav.canShare;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    strengthsView();
    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save image' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/image saved/i)).toBeInTheDocument();
    expect(track).toHaveBeenCalledWith('result_card_shared', { feature_id: 'strengths', method: 'download' });
    click.mockRestore();
  });

  it('draws the picture when the card opens, so the tap calls share without waiting', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(nav, { share, canShare: () => true });
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob');
    toBlob.mockClear();
    strengthsView();
    await waitFor(() => expect(toBlob).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(toBlob).toHaveBeenCalledTimes(1); // reused, not drawn again
  });

  it('offers Share, and Save image beside it, where files can be shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share, canShare: () => true });
    strengthsView();
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Save image' })).toBeInTheDocument();
    expect(track).toHaveBeenCalledWith('result_card_shared', { feature_id: 'strengths', method: 'web_share' });
  });

  it('does not track when the student closes the share sheet', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('x', 'AbortError'));
    Object.assign(navigator, { share, canShare: () => true });
    strengthsView();
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Share' })).not.toBeDisabled());
    expect(track).not.toHaveBeenCalled();
  });

  it('says so, quietly, if the picture cannot be made', async () => {
    delete nav.share;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(null));
    strengthsView();
    fireEvent.click(screen.getByRole('button', { name: 'Save image' }));
    expect(await screen.findByText(/couldn't make the image/i)).toBeInTheDocument();
  });

  it('shows no Share or Save image on the check-ins', () => {
    const scores = Object.fromEntries((TESTS.checkin.items ?? []).map((i) => [i.d, 80]));
    render(
      <MemoryRouter>
        <ResultView cur={TESTS.checkin} curId="checkin" data={{ kind: 'checkin', scores, total: 26 }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: /share|save image/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Your card')).not.toBeInTheDocument();
  });

  it.each([
    ['values', { kind: 'values', top: ['Growth', 'Freedom'] }],
    ['bigfive', { kind: 'bigfive', archetype: { name: 'The Anchor', desc: 'x' }, scores: { Openness: 80, Warmth: 60 } }],
    ['strengthshadow', { kind: 'type', top: ['The Peacemaker'], scores: { 'The Peacemaker': 90, 'The Empath': 50 } }],
  ])('shows it on %s', (id, data) => {
    delete nav.share;
    render(
      <MemoryRouter>
        <ResultView cur={TESTS[id]} curId={id} data={data as React.ComponentProps<typeof ResultView>['data']} accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Your card' }));
    expect(screen.getByRole('button', { name: 'Save image' })).toBeInTheDocument();
  });
});
