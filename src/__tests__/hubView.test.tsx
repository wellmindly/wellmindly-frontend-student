import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { HubView, testDuration, cleanResultLabel } from '../components/discover/HubView';
import { TESTS, DISCOVER_TEST_ORDER } from '../components/discover/types';

beforeEach(() => localStorage.clear());

describe('quiz hub list', () => {
  it('shows every quiz as one row with its length, and starts it on tap', () => {
    const startTest = vi.fn();
    render(<HubView startTest={startTest} goTo={() => {}} as="h2" />);
    const rows = DISCOVER_TEST_ORDER.map((id) => screen.getByRole('button', { name: new RegExp(TESTS[id].title) }));
    expect(rows).toHaveLength(5);
    expect(within(rows[0]).getByText('15 sec')).toBeInTheDocument();
    fireEvent.click(rows[1]);
    expect(startTest).toHaveBeenCalledWith(DISCOVER_TEST_ORDER[1]);
  });

  it('adds no hero copy or promo chips above the list in the dashboard', () => {
    render(<HubView startTest={() => {}} goTo={() => {}} as="h2" />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByText(/never a diagnosis/i)).not.toBeInTheDocument();
  });

  it('keeps its own h1 on the public page', () => {
    render(<HubView startTest={() => {}} goTo={() => {}} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/get to know yourself/i);
  });

  it('marks a taken quiz with its last result, or plain Done', () => {
    render(
      <HubView startTest={() => {}} goTo={() => {}} as="h2"
        doneIds={new Set(['mood', 'values'])} lastResults={{ mood: 'Steady', values: 'MODERATE_BAND' }} />,
    );
    expect(screen.getByText('Steady')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('helpers', () => {
    expect(testDuration('Quick · 15 sec')).toBe('15 sec');
    expect(testDuration(undefined)).toBe('~2 min');
    expect(cleanResultLabel('SEVERE')).toBeNull();
    expect(cleanResultLabel('Steady and balanced')).toBe('Steady and balanced');
  });
});
