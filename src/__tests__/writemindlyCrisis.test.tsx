import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';
import { WriteMindlyTab } from '../components/dashboard/WriteMindlyTab';
import api from '../services/api';

vi.mock('../services/api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));

async function sendMessage(reply: Record<string, unknown>) {
  (api.get as any).mockResolvedValue({ data: { remainingPercent: 100 } });
  (api.post as any).mockResolvedValue({ data: { remainingPercent: 90, ...reply } });
  Element.prototype.scrollIntoView = vi.fn();
  render(
    <MemoryRouter>
      <WriteMindlyTab />
    </MemoryRouter>,
  );
  const box = await screen.findByRole('textbox');
  fireEvent.change(box, { target: { value: 'hello there' } });
  fireEvent.submit(box.closest('form')!);
}

describe('WriteMindly crisis card', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('writemindlyAiConsent.v1', 'granted');
  });

  it('shows the helpline card and keeps the reply when crisis is true', async () => {
    await sendMessage({ response: 'I am here with you.', crisis: true, crisisUrl: '/crisis' });
    expect(await screen.findByText('I am here with you.')).toBeInTheDocument();
    const region = await screen.findByRole('region', { name: /helpline support/i });
    expect(region).toHaveTextContent("You don't have to go through this alone.");
    expect(region).toHaveTextContent('If you are in immediate danger, call your local emergency number.');
    const link = screen.getByRole('link', { name: 'See helplines near you' });
    expect(link).toHaveAttribute('href', '/crisis');
  });

  it('shows no card when crisis is absent or false', async () => {
    await sendMessage({ response: 'Tell me more.', crisis: false });
    expect(await screen.findByText('Tell me more.')).toBeInTheDocument();
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: /helpline support/i })).toBeNull();
  });
});
