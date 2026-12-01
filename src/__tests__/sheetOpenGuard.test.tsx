import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Sheet, SHEET_OPEN_GUARD_MS } from '../components/ui/Sheet';

const scrim = () => document.querySelector('.bg-ink-900\\/45') as HTMLElement;

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-06-01T10:00:00Z') }));
afterEach(() => vi.useRealTimers());

describe('Sheet open guard', () => {
  it('ignores a backdrop or close tap that lands right after it opens', () => {
    const onClose = vi.fn();
    render(<Sheet open onClose={onClose} title="Confirm">body</Sheet>);
    fireEvent.click(scrim(), { detail: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }), { detail: 1 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on the same taps once the guard window has passed', () => {
    const onClose = vi.fn();
    render(<Sheet open onClose={onClose} title="Confirm">body</Sheet>);
    vi.setSystemTime(Date.now() + SHEET_OPEN_GUARD_MS + 1);
    fireEvent.click(scrim(), { detail: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }), { detail: 1 });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('restarts the window each time it reopens', () => {
    const onClose = vi.fn();
    const { rerender } = render(<Sheet open={false} onClose={onClose} title="Confirm">body</Sheet>);
    vi.setSystemTime(Date.now() + 5000);
    rerender(<Sheet open onClose={onClose} title="Confirm">body</Sheet>);
    fireEvent.click(scrim(), { detail: 1 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('never ignores a keyboard-activated Close (detail 0), even right after opening', () => {
    const onClose = vi.fn();
    render(<Sheet open onClose={onClose} title="Confirm">body</Sheet>);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }), { detail: 0 });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
