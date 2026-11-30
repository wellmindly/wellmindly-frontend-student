import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { WellbeingChart } from '../components/dashboard/WellbeingChart';
import type { TimelinePoint } from '../types/student';

const point = (id: string, iso: string): TimelinePoint => ({
  id,
  date: iso,
  score: 20,
  maxScore: 30,
  percentage: 67,
  classification: 'ok',
  aiFeedback: null,
  answers: null,
  quizTitle: 'Emotional Check-in',
  quizCategory: 'wellbeing',
});

function axisLabels(container: HTMLElement) {
  const axis = container.querySelector('div.absolute.bottom-0');
  return Array.from(axis?.querySelectorAll('span') ?? [])
    .map((s) => s.textContent)
    .filter(Boolean);
}

describe('WellbeingChart', () => {
  it('does not repeat an x-axis label for snapshots on the same day', () => {
    const { container } = render(
      <WellbeingChart
        onViewDetails={() => {}}
        timeline={[
          point('a', '2026-11-30T08:00:00Z'),
          point('b', '2026-11-30T10:00:00Z'),
          point('c', '2026-11-30T12:00:00Z'),
        ]}
      />,
    );
    expect(axisLabels(container)).toHaveLength(1);
  });

  it('keeps the screen-reader table inside a clipped wrapper', () => {
    const { container } = render(
      <WellbeingChart onViewDetails={() => {}} timeline={[point('a', '2026-11-30T08:00:00Z')]} />,
    );
    const table = container.querySelector('table');
    expect(table?.parentElement).toHaveClass('sr-only');
  });
});
