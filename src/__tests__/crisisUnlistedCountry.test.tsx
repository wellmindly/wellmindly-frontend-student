import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api';
import { CrisisPage } from '../pages/CrisisPage';
import { UnlistedCountryNotice, HELPLINE_DIRECTORY_URL } from '../components/crisis/UnlistedCountryNotice';

vi.mock('../services/api', () => ({ default: { get: vi.fn() }, apiErrorMessage: vi.fn() }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, isAuthenticated: false }) }));

const hotline = (id: string, country: string, name: string) => ({
  id, name, description: `${name} helps`, phone: '123', website: '', category: 'Crisis & Suicide Support', country,
});
const LIST = [hotline('1', 'United States', '988 Lifeline'), hotline('2', 'India', 'Tele-MANAS')];

function setDevice(tz: string, lang: string) {
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: tz } as Intl.ResolvedDateTimeFormatOptions);
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(lang);
}

describe('CrisisPage for a country without helplines', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({ data: { hotlines: LIST } });
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('keeps the device country, says there is no listing, and does not show the US list', async () => {
    setDevice('Europe/Paris', 'en-US');
    render(<MemoryRouter><CrisisPage /></MemoryRouter>);
    expect(await screen.findByText("We don't have a listed helpline for France yet")).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Helplines in France' })).toBeInTheDocument();
    expect(screen.queryByText('988 Lifeline')).toBeNull();
    expect(screen.getByText(/call your local emergency number now/i)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /findahelpline\.com/i });
    expect(link).toHaveAttribute('href', HELPLINE_DIRECTORY_URL);
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(screen.getByRole('button', { name: /France/ })).toBeInTheDocument(); // still selectable in the country control
  });

  it('lets the student pick a listed country from the notice', async () => {
    setDevice('Europe/Paris', 'en-US');
    render(<MemoryRouter><CrisisPage /></MemoryRouter>);
    await screen.findByText("We don't have a listed helpline for France yet");
    fireEvent.click(screen.getByRole('button', { name: 'India' }));
    expect(await screen.findByText('Tele-MANAS helps')).toBeInTheDocument();
    expect(screen.queryByText(/We don't have a listed helpline/)).toBeNull();
  });

  it('still opens on the right list for a listed country', async () => {
    setDevice('Asia/Kolkata', 'en-IN');
    render(<MemoryRouter><CrisisPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Tele-MANAS helps')).toBeInTheDocument());
    expect(screen.queryByText(/We don't have a listed helpline/)).toBeNull();
  });

  it('keeps the bundled fallback list when the API fails', async () => {
    setDevice('Asia/Kolkata', 'en-IN');
    (api.get as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<MemoryRouter><CrisisPage /></MemoryRouter>);
    expect(await screen.findByText('Tele-MANAS')).toBeInTheDocument();
  });
});

describe('UnlistedCountryNotice', () => {
  it('offers alternatives only when there are some', () => {
    const { rerender } = render(<UnlistedCountryNotice country="Chile" alternatives={[]} onPick={() => {}} />);
    expect(screen.queryByText(/another country/)).toBeNull();
    rerender(<UnlistedCountryNotice country="Chile" alternatives={['India']} onPick={() => {}} />);
    expect(screen.getByRole('button', { name: 'India' })).toBeInTheDocument();
  });
});
