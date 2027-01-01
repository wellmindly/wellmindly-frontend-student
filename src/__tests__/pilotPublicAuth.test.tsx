import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api';
import { LoginPage } from '../pages/Login';
import { CounselorsPage } from '../pages/CounselorsPage';
import { deviceTimezone, timezoneField } from '../lib/deviceTimezone';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ loginSuccess: vi.fn(), user: null }) }));
vi.mock('../services/api', () => ({
  default: { post: vi.fn(), get: vi.fn(() => Promise.resolve({ data: {} })) },
  apiErrorMessage: vi.fn((_e: unknown, f: string) => f),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn(), openConsentPreferences: vi.fn() }));
vi.mock('../components/auth/GoogleAuthButtons', () => ({ GoogleAuthButtons: () => null }));

const post = api.post as unknown as ReturnType<typeof vi.fn>;
const realDTF = Intl.DateTimeFormat;

function deviceZone(zone: string | undefined) {
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(
    () => ({ resolvedOptions: () => ({ timeZone: zone }) }) as unknown as Intl.DateTimeFormat,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(Intl.DateTimeFormat).toBe(realDTF);
});

describe('device timezone', () => {
  it.each(['Asia/Kolkata', 'America/Argentina/Buenos_Aires', 'Etc/GMT+5'])('sends %s', (zone) => {
    deviceZone(zone);
    expect(deviceTimezone()).toBe(zone);
    expect(timezoneField()).toEqual({ timezone: zone });
  });

  it.each(['UTC', 'Etc/UTC', 'etc/uct', 'GMT', 'Etc/GMT', 'Etc/GMT0', 'Etc/Universal', 'Zulu', 'Etc/Zulu', 'Greenwich'])(
    'skips the UTC alias %s',
    (zone) => {
      deviceZone(zone);
      expect(deviceTimezone()).toBeUndefined();
      expect(timezoneField()).toEqual({});
    },
  );

  it('skips a missing or malformed zone, and a throwing Intl', () => {
    deviceZone(undefined);
    expect(timezoneField()).toEqual({});
    deviceZone('not a zone');
    expect(timezoneField()).toEqual({});
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new RangeError('no Intl');
    });
    expect(timezoneField()).toEqual({});
  });
});

describe('timezone at sign-in and sign-up', () => {
  it('sign in sends the device zone', async () => {
    deviceZone('Asia/Kolkata');
    post.mockResolvedValue({ data: { token: 't', user: { id: 'u1' } } });
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/Student Email Address/), { target: { value: 'a@college.edu' } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/auth/login', expect.objectContaining({ timezone: 'Asia/Kolkata' })));
  });

  it('sign up sends it with the verification code', async () => {
    deviceZone('Europe/Berlin');
    post.mockResolvedValue({ data: { token: 't', user: { id: 'u1' } } });
    render(<MemoryRouter><LoginPage initialMode="register" /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/First Name/), { target: { value: 'Asha' } });
    fireEvent.change(screen.getByLabelText(/Last Name/), { target: { value: 'Rao' } });
    fireEvent.change(screen.getByLabelText(/Student Email Address/), { target: { value: 'a@college.edu' } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Verification Code' }));
    fireEvent.change(await screen.findByLabelText(/Verification Code/), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and Sign Up' }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/auth/register', expect.objectContaining({ otp: '123456', timezone: 'Europe/Berlin' })),
    );
  });

  it('a UTC device sends no timezone at all', async () => {
    deviceZone('Etc/UTC');
    post.mockResolvedValue({ data: { token: 't', user: { id: 'u1' } } });
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/Student Email Address/), { target: { value: 'a@college.edu' } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1]).not.toHaveProperty('timezone');
  });
});

describe('/counselors', () => {
  const renderPage = () => render(<MemoryRouter><CounselorsPage /></MemoryRouter>);

  it('makes no claims the product does not support', () => {
    const { container } = renderPage();
    const text = container.textContent ?? '';
    for (const claim of [
      /consultation tickets/i,
      /chat reviews/i,
      /onboarding course/i,
      /2-hour/i,
      /payout/i,
      /twice a month/i,
      /compensat/i,
      /peer reviews/i,
      /review student assessments/i,
    ]) {
      expect(text).not.toMatch(claim);
    }
    // What the portal does: availability, video-link sessions, notes, profile and expertise.
    expect(text).toMatch(/availability/i);
    expect(text).toMatch(/video link/i);
    expect(text).toMatch(/session notes/i);
    expect(text).toMatch(/expertise areas/i);
    expect(text).not.toMatch(/\b(journey|wellness|mental health|resilience|transform|empower)/i);
  });

  it('brings the success message into view and focuses it after submit', async () => {
    post.mockResolvedValue({ data: { success: true } });
    renderPage();
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: 'Asha Rao' } });
    fireEvent.change(screen.getByLabelText(/Email address/), { target: { value: 'asha@example.com' } });
    fireEvent.change(screen.getByLabelText(/credentials/i), { target: { value: 'Licensed' } });
    fireEvent.change(screen.getByLabelText(/experience summary/i), { target: { value: 'Five years' } });
    fireEvent.change(screen.getByLabelText(/Why would you like to join/i), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit application/ }));
    const box = await waitFor(() => {
      // The visible box (the span inside it), not the live region above it.
      const el = screen.getAllByText(/Application submitted/).find((n) => n.tagName === 'SPAN');
      expect(el).toBeTruthy();
      return el!.parentElement as HTMLElement;
    });
    await waitFor(() => expect(box).toHaveFocus());
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});
