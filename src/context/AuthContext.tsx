import { prefetchDashboard } from "../lib/prefetch";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import type { ReactNode } from 'react';
import { jwtDecode } from 'jwt-decode';
import type { User } from '../types';
import { forgetRoom } from "../components/talk/roomMemory";
import { forgetAllSeen } from "../lib/talkActivity";
import { forgetNextSession } from "../lib/nextSessionHint";
import { clearChat } from "../components/writemindly/chatStore";
import api from '../services/api';
import { setMemoryToken } from '../lib/sessionToken';
import { clearSessionEndedNotice, onSessionEnded } from '../lib/sessionExpiry';
import { forgetDrafts } from '../lib/drafts';
import { safeLocal } from '../lib/safeStorage';


// ------- Types -------

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  universityId: string | null;
  exp: number;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginSuccess: (token: string, user: User) => void;
  logout: () => void;
}

// ------- Context -------

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ------- Helpers -------

const TOKEN_KEY = 'token';
const USER_KEY = 'user';

/** A corrupt stored user is treated as no session, not as a crash. */
function parseUser(raw: string): User | null {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as User) : null;
  } catch {
    return null;
  }
}

function isTokenExpired(token: string): boolean {
  try {
    const { exp } = jwtDecode<JwtPayload>(token);
    return Date.now() >= exp * 1000;
  } catch {
    return true;
  }
}

// ------- Provider -------

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // On mount, rehydrate auth state from localStorage (blocked storage = signed out)
  useEffect(() => {
    const storedToken = safeLocal.get(TOKEN_KEY);
    const storedUser = safeLocal.get(USER_KEY);

    const parsedUser = storedToken && storedUser && !isTokenExpired(storedToken) ? parseUser(storedUser) : null;
    if (storedToken && parsedUser) {
      const handle = setTimeout(() => {
        setToken(storedToken);
        setUser(parsedUser);
        setIsLoading(false);
      }, 0);

      // Background refresh to reflect real-time university domain / bypass whitelist updates
      api.get('/auth/me')
        .then((res) => {
          if (res.data?.user) {
            setUser(res.data.user);
            safeLocal.set(USER_KEY, JSON.stringify(res.data.user));
          }
        })
        .catch((err) => {
          // 401/403 means the server no longer accepts this token (revoked,
          // account deleted or secret rotated): drop the dead session so the
          // app shows sign-in instead of a dashboard full of failing calls.
          // Any other failure (offline, 5xx) keeps the stored session.
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            setMemoryToken(null);
            safeLocal.remove(TOKEN_KEY);
            safeLocal.remove(USER_KEY);
            clearChat();
            forgetRoom();
            forgetAllSeen();
            forgetNextSession();
            setToken(null);
            setUser(null);
          }
        });

      return () => clearTimeout(handle);
    } else {

      // Clear stale / expired data
      safeLocal.remove(TOKEN_KEY);
      safeLocal.remove(USER_KEY);
      clearChat();
      forgetRoom();
      forgetAllSeen();
      forgetNextSession();
      const handle = setTimeout(() => {
        setIsLoading(false);
      }, 0);
      return () => clearTimeout(handle);
    }
  }, []);

  const loginSuccess = useCallback((newToken: string, newUser: User) => {
    prefetchDashboard();
    clearSessionEndedNotice();
    // Unsent text survives a forced sign-out for the same student only.
    forgetDrafts(newToken);
    clearChat();
    safeLocal.set(TOKEN_KEY, newToken);
    safeLocal.set(USER_KEY, JSON.stringify(newUser));
    // If storage is blocked the write above was skipped: keep the token in memory
    // so API calls in this tab stay signed in (lib/sessionToken.ts). When the write
    // worked, storage stays the only source, so other tabs' sign-outs still apply.
    setMemoryToken(safeLocal.get(TOKEN_KEY) === newToken ? null : newToken);
    setToken(newToken);
    setUser(newUser);
  }, []);

  /** Sign out. `keepDrafts` when the server ended the session, not the student. */
  const endLocalSession = useCallback((keepDrafts: boolean) => {
    if (!keepDrafts) forgetDrafts();
    setMemoryToken(null);
    safeLocal.remove(TOKEN_KEY);
    safeLocal.remove(USER_KEY);
    forgetRoom();
    forgetAllSeen();
    forgetNextSession();
    clearChat();
    setToken(null);
    setUser(null);
  }, []);

  const logout = useCallback(() => endLocalSession(false), [endLocalSession]);

  // The server ended the session (a 401 seen by services/api.ts): sign out like
  // the button, but keep unsent drafts for when the same student signs back in.
  // ProtectedRoute then sends the student to /login.
  useEffect(() => onSessionEnded(() => endLocalSession(true)), [endLocalSession]);

  const value: AuthContextValue = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    loginSuccess,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ------- Hook -------

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
