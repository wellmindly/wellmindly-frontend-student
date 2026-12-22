import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@testing-library/jest-dom';

const get = vi.fn();
vi.mock('../services/api', () => ({
  default: { get: (...a: unknown[]) => get(...a) },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));

import { expectNextSession, rememberNextSession } from '../lib/nextSessionHint';
import { NextSessionCard } from '../components/dashboard/overview/NextSessionCard';
import { TalkRoomList } from '../components/talk/TalkRoomList';
import { TalkNoteBoard } from '../components/talk/TalkNoteBoard';
import { TalkReplyActivity } from '../components/talk/TalkReplyActivity';
import { PasswordInput } from '../components/ui';
import { AuthForm } from '../components/auth/AuthForm';
import { HubView } from '../components/discover/HubView';

const MIN = 60_000;
const signInAs = (id: string) => localStorage.setItem('user', JSON.stringify({ id, role: 'STUDENT' }));
const upcoming = () => ({
  id: 's1',
  status: 'CONFIRMED',
  startTime: new Date(Date.now() + 26 * 60 * MIN).toISOString(),
  endTime: new Date(Date.now() + 27 * 60 * MIN).toISOString(),
  meetingLink: 'https://meet.jit.si/room',
  counselor: { user: { firstName: 'Asha', lastName: 'Rao' } },
});
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  localStorage.clear();
  get.mockReset();
});
afterEach(() => localStorage.clear());

describe('next-session hint', () => {
  it('is per account, and off when signed out or never recorded', () => {
    expect(expectNextSession()).toBe(false);
    rememberNextSession(true); // no user: not kept
    expect(expectNextSession()).toBe(false);
    signInAs('a');
    expect(expectNextSession()).toBe(false);
    rememberNextSession(true);
    expect(expectNextSession()).toBe(true);
    signInAs('b');
    expect(expectNextSession()).toBe(false);
    signInAs('a');
    rememberNextSession(false);
    expect(expectNextSession()).toBe(false);
  });

  it('survives a malformed stored value', () => {
    signInAs('a');
    localStorage.setItem('wm_next_session_hint', '{nope');
    expect(expectNextSession()).toBe(false);
  });
});

describe('NextSessionCard holds its space while loading', () => {
  it('last load had a session: skeleton, then the card in its place', async () => {
    signInAs('a');
    rememberNextSession(true);
    const req = deferred<unknown>();
    get.mockReturnValue(req.promise);
    render(<NextSessionCard onOpenSessions={() => {}} />);
    expect(screen.getByTestId('next-session-skeleton')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Loading your next session')).toBeInTheDocument();
    await act(async () => req.resolve({ data: { success: true, data: [upcoming()] } }));
    expect(screen.queryByTestId('next-session-skeleton')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /next session.*with Asha/i })).toBeInTheDocument();
    expect(expectNextSession()).toBe(true);
  });

  it('last load had none: nothing while loading, nothing after', async () => {
    signInAs('a');
    rememberNextSession(false);
    const req = deferred<unknown>();
    get.mockReturnValue(req.promise);
    const { container } = render(<NextSessionCard onOpenSessions={() => {}} />);
    expect(container).toBeEmptyDOMElement();
    await act(async () => req.resolve({ data: { success: true, data: [] } }));
    expect(container).toBeEmptyDOMElement();
  });

  it('a session that is gone collapses the skeleton and is remembered', async () => {
    signInAs('a');
    rememberNextSession(true);
    get.mockResolvedValue({ data: { success: true, data: [] } });
    const { container } = render(<NextSessionCard onOpenSessions={() => {}} />);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(expectNextSession()).toBe(false);
  });

  it('a failed request drops the skeleton and keeps the hint', async () => {
    signInAs('a');
    rememberNextSession(true);
    get.mockRejectedValue(new Error('offline'));
    const { container } = render(<NextSessionCard onOpenSessions={() => {}} />);
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(expectNextSession()).toBe(true);
  });
});

describe('TalkMindly skeletons', () => {
  const noop = () => {};
  it('rooms load as skeleton rows, not a spinner', () => {
    const { container } = render(
      <TalkRoomList profile={{ talkNickname: 'Fox', talkAvatar: 'fox' } as never} onSelectRoom={noop} onRetryRooms={noop} rooms={[]} loadingRooms roomsError={false} />,
    );
    expect(screen.getByTestId('talk-rooms-skeleton')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Loading rooms')).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeNull();
  });

  it('notes load as skeleton cards, not a spinner', () => {
    const { container } = render(
      <TalkNoteBoard
        selectedRoom={{ id: 'r1', name: 'Exams' } as never}
        onBackToRooms={noop}
        sortOrder="recent"
        setSortOrder={noop}
        notes={[]}
        onReact={noop}
        onSelectNote={noop}
        onOpenDropNote={noop}
        onRequestReportNote={noop}
        onRequestDeleteNote={noop}
        onRequestHideAuthorOfNote={noop}
        loadingNotes
      />,
    );
    expect(screen.getByTestId('talk-notes-skeleton')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Loading notes')).toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).toBeNull();
  });
});

describe('pressed states', () => {
  it('room rows, the nickname link and reply activity rows have press feedback', () => {
    render(
      <TalkRoomList
        profile={{ talkNickname: 'Fox', talkAvatar: 'fox' } as never}
        onSelectRoom={() => {}}
        onRetryRooms={() => {}}
        onChangeNickname={() => {}}
        rooms={[{ id: 'r1', name: 'Exams', description: 'x' }]}
        loadingRooms={false}
        roomsError={false}
      />,
    );
    expect(screen.getByRole('button', { name: /Exams/ })).toHaveClass('active-press');
    expect(screen.getByRole('button', { name: 'Change nickname' })).toHaveClass('active-press');
  });

  it('reply activity rows', () => {
    render(
      <TalkReplyActivity
        items={[{ noteId: 'n1', roomId: 'r1', roomName: 'Exams', notePreview: 'x', newReplies: 1, lastReplyAt: new Date().toISOString() }]}
        onOpen={() => {}}
      />,
    );
    for (const b of screen.getAllByRole('button')) expect(b).toHaveClass('active-press');
  });

  it('quiz cards', () => {
    render(
      <MemoryRouter>
        <HubView startTest={() => {}} goTo={() => {}} />
      </MemoryRouter>,
    );
    const cards = screen.getAllByRole('button').filter((b) => b.className.includes('min-h-[72px]'));
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) expect(c).toHaveClass('active-press');
  });
});

describe('auth touch targets and placeholders', () => {
  it('the password reveal button is 44 px, and the field leaves room for it', () => {
    render(<PasswordInput label="Password" value="" onChange={() => {}} />);
    const reveal = screen.getByRole('button', { name: 'Show password' });
    expect(reveal).toHaveClass('h-11', 'w-11');
    expect(screen.getByLabelText('Password')).toHaveClass('pr-14');
  });

  const props = {
    firstName: '', lastName: '', email: '', password: '', otp: '', otpSent: false, resetOtpSent: false,
    errors: {}, submitting: false, failedAttempt: 0,
    onFirstNameChange: () => {}, onLastNameChange: () => {}, onEmailChange: () => {}, onPasswordChange: () => {},
    onOtpChange: () => {}, onSubmit: () => {}, onSwitchMode: () => {}, onSendOtp: () => {}, onSendResetOtp: () => {},
  };

  it('login: short placeholders, and the text links are 44 px tall', () => {
    render(<MemoryRouter><AuthForm mode="login" {...props} /></MemoryRouter>);
    expect(screen.getByPlaceholderText('you@yourcollege.edu')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Password')).toBeInTheDocument();
    for (const name of [/Don't have an account\? Sign Up/, /Forgot password\?/]) {
      const b = screen.getByRole('button', { name });
      expect(b).toHaveClass('h-11', 'min-h-11');
      expect(b).not.toHaveClass('h-9');
    }
  });

  it('register and reset keep the meaning', () => {
    const { unmount } = render(<MemoryRouter><AuthForm mode="register" {...props} /></MemoryRouter>);
    expect(screen.getByRole('button', { name: /Already have an account\? Sign In/ })).toHaveClass('h-11');
    unmount();
    render(<MemoryRouter><AuthForm mode="forgot-password" {...props} resetOtpSent /></MemoryRouter>);
    expect(screen.getByPlaceholderText('New password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Back to Sign In/ })).toHaveClass('h-11');
  });
});
