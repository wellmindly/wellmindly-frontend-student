import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { useNearViewport } from '../hooks/useNearViewport';

function Probe({ id }: { id: string }) {
  const near = useNearViewport(id, { fallbackMs: 5000 });
  return <p data-testid="out">{near ? 'near' : 'far'}</p>;
}

type IOCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

describe('useNearViewport', () => {
  const realIO = globalThis.IntersectionObserver;
  afterEach(() => {
    globalThis.IntersectionObserver = realIO;
    vi.useRealTimers();
  });

  it('answers true at once when the element does not exist', () => {
    render(<Probe id="missing" />);
    expect(screen.getByTestId('out').textContent).toBe('near');
  });

  it('answers true at once without IntersectionObserver', () => {
    // @ts-expect-error simulate an environment without the API
    globalThis.IntersectionObserver = undefined;
    render(<><div id="sec" /><Probe id="sec" /></>);
    expect(screen.getByTestId('out').textContent).toBe('near');
  });

  it('waits until the element intersects, then latches', () => {
    let cb: IOCallback = () => {};
    const disconnect = vi.fn();
    globalThis.IntersectionObserver = class {
      constructor(c: IOCallback) { cb = c; }
      observe() {}
      disconnect = disconnect;
    } as unknown as typeof IntersectionObserver;
    render(<><div id="sec" /><Probe id="sec" /></>);
    expect(screen.getByTestId('out').textContent).toBe('far');
    act(() => cb([{ isIntersecting: false }]));
    expect(screen.getByTestId('out').textContent).toBe('far');
    act(() => cb([{ isIntersecting: true }]));
    expect(screen.getByTestId('out').textContent).toBe('near');
    act(() => cb([{ isIntersecting: false }]));
    expect(screen.getByTestId('out').textContent).toBe('near');
    expect(disconnect).toHaveBeenCalled();
  });

  it('falls back to true after the timeout if the section is never seen', () => {
    vi.useFakeTimers();
    globalThis.IntersectionObserver = class {
      observe() {}
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
    render(<><div id="sec" /><Probe id="sec" /></>);
    expect(screen.getByTestId('out').textContent).toBe('far');
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByTestId('out').textContent).toBe('near');
  });
});
