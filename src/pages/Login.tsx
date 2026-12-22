import { markStudyPromptPending } from "../lib/studyDetails";
import { prefetchDashboard } from "../lib/prefetch";
import { useState, useEffect } from "react";
import type { CredentialResponse } from '@react-oauth/google';
import { motion } from "framer-motion";
import api, { apiErrorMessage } from '../services/api';
import { SLOW_REQUEST_TIMEOUT_MS } from '../services/requestTimeouts';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { CrisisBanner, Logo, SkipLink } from '../components/ui';
import { AuthBrandPanel, AuthAlerts, GoogleAuthButtons, AuthForm } from '../components/auth';
import { config } from '../config';
import { trackEvent } from "../lib/analytics";
import { safeRedirectPath } from "../lib/safeRedirect";
import { timezoneField } from "../lib/deviceTimezone";
import { usePageMeta, PAGE_META } from "../lib/pageMeta";
import { safeSession } from '../lib/safeStorage';
import { SESSION_ENDED_MESSAGE, clearSessionEndedNotice, sessionEndedNotice } from '../lib/sessionExpiry';

/** Resolve the ?redirect= param to a safe in-app path, appending showResult if present. */
function resolveRedirect(params: URLSearchParams, testIdParam: string | null): string {
  const resultParam = testIdParam || params.get("showResult") || params.get("testId");
  const fallback = resultParam
    ? `/dashboard?tab=${resultParam === "checkin" ? "checkin" : "discover"}&showResult=${encodeURIComponent(resultParam)}`
    : "/dashboard";
  const safe = safeRedirectPath(params.get("redirect")) ?? fallback;
  if (!resultParam) return safe;
  if (safe.includes("showResult=")) return safe;
  return `${safe}${safe.includes("?") ? "&" : "?"}showResult=${encodeURIComponent(resultParam)}`;
}

/**
 * Student-facing copy for the auth endpoints' failure modes. The server's own
 * text is used where it is already clear; the cases below get wording that says
 * what happened and what to do next.
 *  - 503: the code email could not be sent, so no code exists to wait for.
 *  - 429: the auth routes are rate-limited.
 *  - expired / locked / missing code: the student needs a fresh code (5 wrong
 *    attempts lock the current one), so point them at "Resend Code".
 */
function authErrorMessage(err: unknown, fallback: string): string {
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status === 503) {
    return "We couldn't send the email right now. Please try again in a few minutes.";
  }
  if (status === 429) {
    return "Too many attempts. Please wait a few minutes, then try again.";
  }
  const message = apiErrorMessage(err, fallback);
  const lower = message.toLowerCase();
  if (lower.includes("too many incorrect attempts")) {
    return "That code was entered incorrectly too many times, so it no longer works. Tap \"Resend Code\" for a new one.";
  }
  if (lower.includes("code has expired")) {
    return "That code has expired. Tap \"Resend Code\" for a new one.";
  }
  if (lower.includes("request a verification code first")) {
    return "That code is no longer valid. Tap \"Resend Code\" for a new one.";
  }
  if (lower.includes("incorrect verification code")) {
    return "That code isn't right. Check the latest email from us and try again.";
  }
  return message;
}

/** The current code can never succeed (expired, locked or gone): clear the field. */
function isCodeSpent(err: unknown): boolean {
  const lower = apiErrorMessage(err, "").toLowerCase();
  return (
    lower.includes("too many incorrect attempts") ||
    lower.includes("code has expired") ||
    lower.includes("request a verification code first")
  );
}

export function LoginPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' } = {}) {
  const { loginSuccess, user } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  // Most people on this page are about to land on the dashboard; start fetching it.
  useEffect(() => { prefetchDashboard(); }, []);

  // Redirect to dashboard (or custom redirect path) if user is already authenticated
  useEffect(() => {
    if (user && !submitting) {
      const params = new URLSearchParams(window.location.search);
      const testIdParam = params.get("testId") || params.get("showResult");
      navigate(resolveRedirect(params, testIdParam), { replace: true });
    }
  }, [user, submitting, navigate]);
  
  const [mode, setMode] = useState<'login' | 'register' | 'forgot-password'>(initialMode);
  const [resetOtpSent, setResetOtpSent] = useState(false);

  usePageMeta(
    mode === 'login' ? PAGE_META.login : mode === 'register' ? PAGE_META.register : PAGE_META.resetPassword,
  );
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; firstName?: string; lastName?: string; otp?: string }>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [globalSuccess, setGlobalSuccess] = useState<string | null>(null);
  const [failedAttempt, setFailedAttempt] = useState(0);
  // Set when the server ended the session and ProtectedRoute brought the student here.
  const [sessionNotice] = useState(() => (sessionEndedNotice() ? SESSION_ENDED_MESSAGE : null));
  useEffect(() => { clearSessionEndedNotice(); }, []);

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  // Replace, not push: the sign-in page is not a step back from the app. Back
  // (browser, Android, an iOS edge swipe) from the dashboard's Home would
  // otherwise land on /login, which only bounces a signed-in student forward.
  const navigateAfterAuth = () => {
    const params = new URLSearchParams(window.location.search);
    const testIdParam = params.get("testId") || params.get("showResult");
    if (params.has("redirect") || testIdParam) {
      navigate(resolveRedirect(params, testIdParam), { replace: true });
    } else {
      const pendingTest = safeSession.get("last_test_started");
      if (pendingTest === "checkin") {
        safeSession.remove("last_test_started");
        navigate("/dashboard?tab=checkin&showResult=checkin", { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    }
  };

  const handleGoogleSuccess = async (response: CredentialResponse) => {
    try {
      const res = await api.post('/auth/google/callback', { idToken: response.credential, ...timezoneField() });
      const { token, user } = res.data;
      loginSuccess(token, user);
      trackEvent('login_completed', { method: 'google' });
      navigateAfterAuth();
    } catch (err) {
      const errorMsg = apiErrorMessage(err, "Google Authentication failed.");
      setGlobalError(errorMsg);
    }
  };

  const handleMobileGoogleLogin = async () => {
    try {
      setGlobalError(null);
      setSubmitting(true);
      const { SocialLogin } = await import('@capgo/capacitor-social-login');
      // Must be the *web* OAuth client ID: Credential Manager mints the ID
      // token for it, and the backend verifies that audience.
      await SocialLogin.initialize({
        google: {
          webClientId: config.googleClientId,
          // iOS only: the plugin ignores Google on iOS without iOSClientId.
          // iOSServerClientId keeps the ID token audience = web client ID.
          ...(config.googleIosClientId
            ? { iOSClientId: config.googleIosClientId, iOSServerClientId: config.googleClientId }
            : {}),
          mode: 'online',
        },
      });

      // No `scopes` option: on Android the plugin always requests
      // openid/email/profile itself, and passing *any* scopes array makes it
      // reject unless MainActivity implements
      // ModifiedMainActivityForSocialLoginPlugin. Those three are all we need.
      const login = await SocialLogin.login({ provider: 'google', options: {} });
      const idToken =
        login.provider === 'google' && login.result.responseType === 'online'
          ? login.result.idToken
          : null;
      if (idToken) {
        const res = await api.post('/auth/google/callback', { idToken, ...timezoneField() });
        const { token, user } = res.data;
        loginSuccess(token, user);
        trackEvent('login_completed', { method: 'google' });
        navigateAfterAuth();
      } else {
        throw new Error("No ID Token returned from Google Sign-In.");
      }
    } catch (err: any) {
      console.error("Native Google Auth Error:", err);
      const backendError = apiErrorMessage(err, "");
      const errStr = `${err?.message || ''} ${err?.code || ''}`;
      if (errStr.includes('12501') || errStr.toLowerCase().includes('cancel')) {
        // User cancelled, do nothing
      } else if (backendError && backendError !== "Authentication failed. Please verify credentials.") {
        setGlobalError(backendError);
      } else {
        const codeSuffix = err?.code
          ? ` (code: ${err.code}${err?.message && !err.message.includes(err.code) ? ` - ${err.message}` : ''})`
          : (err?.message ? ` (${err.message})` : '');
        setGlobalError(`We couldn't sign you in with Google right now${codeSuffix}. Please try again, or use your email and password.`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // iOS only (the button is hidden elsewhere). Sends Apple's identity token to
  // the backend, which verifies it against Apple's keys. Apple returns the
  // user's name only on the first authorization, so it is forwarded now.
  const handleAppleLogin = async () => {
    try {
      setGlobalError(null);
      setSubmitting(true);
      const { SocialLogin } = await import('@capgo/capacitor-social-login');
      await SocialLogin.initialize({ apple: { useProperTokenExchange: true } });

      const nonce = crypto.randomUUID();
      // Apple gets only the SHA-256 (hex) of the nonce, which the plugin passes
      // through as is; the backend gets the raw value and checks the token carries
      // its hash. So a captured identity token alone can't be replayed.
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
      const hashedNonce = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      const login = await SocialLogin.login({
        provider: 'apple',
        options: { scopes: ['email', 'name'], nonce: hashedNonce },
      });
      const result = login.provider === 'apple' ? login.result : null;
      if (!result?.idToken) {
        throw new Error("No identity token returned from Sign in with Apple.");
      }
      const res = await api.post('/auth/apple/callback', {
        idToken: result.idToken,
        nonce,
        // Raw code (needs useProperTokenExchange); the backend exchanges it for
        // a refresh token so Apple can revoke it on account deletion.
        authorizationCode: result.authorizationCode ?? undefined,
        firstName: result.profile?.givenName ?? undefined,
        lastName: result.profile?.familyName ?? undefined,
        ...timezoneField(),
      });
      const { token, user } = res.data;
      loginSuccess(token, user);
      trackEvent('login_completed', { method: 'apple' });
      navigateAfterAuth();
    } catch (err: any) {
      console.error("Native Apple Auth Error:", err);
      const errStr = `${err?.message || ''} ${err?.code || ''}`.toLowerCase();
      if (errStr.includes('cancel') || errStr.includes('1001')) {
        // User cancelled, do nothing
        return;
      }
      const backendError = apiErrorMessage(err, "");
      setGlobalError(
        backendError && backendError !== "Authentication failed. Please verify credentials."
          ? backendError
          : "We couldn't sign you in with Apple right now. Please try again, or use your email and password.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);
    const isResend = otpSent;
    const next: { email?: string; password?: string; firstName?: string; lastName?: string } = {};
    if (!firstName.trim()) next.firstName = "First name is required.";
    if (!lastName.trim()) next.lastName = "Last name is required.";
    
    const e = email.trim();
    if (!e) next.email = "Email is required.";
    else if (!EMAIL_RE.test(e)) next.email = "Enter a valid email address.";
    
    if (!password) next.password = "Password is required.";
    else if (password.length < 8) next.password = "Password must be at least 8 characters.";
    
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setFailedAttempt((n) => n + 1);
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/auth/send-otp", { email }, { timeout: SLOW_REQUEST_TIMEOUT_MS });
      setOtpSent(true);
      setGlobalSuccess(
        isResend
          ? "A new code is on its way to " + email
          : "We've emailed a 6-digit code to " + email + ". It expires in 5 minutes.",
      );
    } catch (err) {
      setGlobalError(authErrorMessage(err, "Failed to send verification code. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const validate = () => {
    const next: { email?: string; password?: string; firstName?: string; lastName?: string; otp?: string } = {};
    if (mode === 'register') {
      if (!firstName.trim()) next.firstName = "First name is required.";
      if (!lastName.trim()) next.lastName = "Last name is required.";
      if (otpSent && !otp.trim()) next.otp = "Verification code is required.";
    }
    const e = email.trim();
    if (!e) next.email = "Email is required.";
    else if (!EMAIL_RE.test(e)) next.email = "Enter a valid email address.";
    
    if (!password) next.password = "Password is required.";
    else if (password.length < 8) next.password = "Password must be at least 8 characters.";
    
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSendResetOtp = async () => {
    setGlobalError(null);
    setGlobalSuccess(null);
    const isResend = resetOtpSent;
    const next: { email?: string } = {};
    const e = email.trim();
    if (!e) next.email = "Email is required.";
    else if (!EMAIL_RE.test(e)) next.email = "Enter a valid email address.";

    setErrors(next);
    if (Object.keys(next).length > 0) {
      setFailedAttempt((n) => n + 1);
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/auth/forgot-password", { email });
      setResetOtpSent(true);
      // The server answers the same way whether or not the account exists (no
      // account enumeration), so the copy has to be conditional too.
      setGlobalSuccess(
        isResend
          ? "If an account exists for " + email + ", a new code is on its way."
          : "If an account exists for " + email + ", we've emailed it a 6-digit code. Enter it below with your new password.",
      );
    } catch (err) {
      setGlobalError(authErrorMessage(err, "Failed to send reset code. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async () => {
    setGlobalError(null);
    const next: { email?: string; password?: string; otp?: string } = {};
    const e = email.trim();
    if (!e) next.email = "Email is required.";
    else if (!EMAIL_RE.test(e)) next.email = "Enter a valid email address.";
    
    if (!password) next.password = "New password is required.";
    else if (password.length < 8) next.password = "Password must be at least 8 characters.";
    
    if (!otp.trim()) next.otp = "Verification code is required.";

    setErrors(next);
    if (Object.keys(next).length > 0) {
      setFailedAttempt((n) => n + 1);
      return;
    }

    setSubmitting(true);
    try {
      await api.post("/auth/reset-password", { email, otp, newPassword: password, role: 'STUDENT' });
      setGlobalError(null);
      setGlobalSuccess("Password has been reset successfully! Please sign in with your new password.");
      setMode('login');
      setResetOtpSent(false);
      setOtp("");
      setPassword("");
    } catch (err) {
      if (isCodeSpent(err)) setOtp("");
      setGlobalError(authErrorMessage(err, "Failed to reset password. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setGlobalError(null);
    
    if (mode === 'forgot-password') {
      if (!resetOtpSent) {
        await handleSendResetOtp();
      } else {
        await handleResetPassword();
      }
      return;
    }

    if (mode === 'register' && !otpSent) {
      await handleSendOtp();
      return;
    }

    if (!validate()) {
      setFailedAttempt((n) => n + 1);
      return;
    }
    
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload = mode === 'login'
        ? { email, password, role: 'STUDENT', ...timezoneField() }
        : { email, password, firstName, lastName, otp, ...timezoneField() };
        
      const response = await api.post(endpoint, payload);
      const { token, user } = response.data;
      // A new account sees the one optional study-details screen first.
      if (mode === 'register') markStudyPromptPending();
      loginSuccess(token, user);
      trackEvent(mode === 'login' ? 'login_completed' : 'registration_completed', { method: 'email' });
      navigateAfterAuth();
    } catch (err) {
      if (mode === 'register' && isCodeSpent(err)) setOtp("");
      setGlobalError(authErrorMessage(err, "Authentication failed. Please verify credentials."));
    } finally {
      setSubmitting(false);
    }
  };

  const clearGlobal = () => {
    if (globalError) setGlobalError(null);
    if (globalSuccess) setGlobalSuccess(null);
  };

  const handleSwitchMode = (targetMode: 'login' | 'register' | 'forgot-password') => {
    setMode(targetMode);
    setOtpSent(false);
    setResetOtpSent(false);
    setOtp("");
    setPassword("");
    setErrors({});
    setGlobalError(null);
    setGlobalSuccess(null);
  };

  return (
    <>
      <SkipLink />
      {/* Same helpline strip as the public pages: someone in distress may land
          here first. Sticky so it stays in view while the card scrolls. */}
      <div className="sticky top-0 z-[var(--z-sticky)]">
        <CrisisBanner onAction={() => navigate("/crisis")} className="pt-[var(--safe-area-top)]" />
      </div>
      <main id="main-content" tabIndex={-1} className="min-h-screen w-full flex flex-col lg:flex-row bg-paper font-sans overflow-hidden">
        {/* LEFT PANEL: Branding & Visuals (Hidden on small screens, full width on large) */}
        <AuthBrandPanel />

      {/* RIGHT PANEL: Login/Signup Form */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 sm:p-12 [@media(max-height:699px)]:p-3 [@media(max-height:600px)_and_(max-width:639px)]:p-2! [@media(max-height:699px)]:justify-start bg-paper-2 lg:bg-card relative">
        {/* Mobile header (small screens only). In normal flow, not absolute: the
            card is taller than a phone viewport, so an absolutely placed logo
            ended up hidden behind it - leaving no visible way home on mobile.
            The safe-area top padding keeps it clear of the edge-to-edge Android
            status bar. */}
        <div className="lg:hidden [@media(max-height:699px)]:hidden w-full max-w-md mb-4">
          <Logo size="sm" />
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-card lg:bg-transparent rounded-3xl lg:rounded-none shadow-xl lg:shadow-none border border-line/60 lg:border-none p-6 sm:p-8 lg:p-0 [@media(max-height:699px)]:p-4 [@media(max-height:600px)_and_(max-width:639px)]:p-3! relative"
        >
          <AuthAlerts 
            error={globalError}
            success={globalSuccess}
            notice={sessionNotice}
            onClearError={() => setGlobalError(null)}
            onClearSuccess={() => setGlobalSuccess(null)}
          />

          <div className="mb-8 [@media(max-height:699px)]:mb-3 text-center lg:text-left">
            <h1 className="text-3xl [@media(max-height:699px)]:text-2xl font-black tracking-tight text-ink-900 mb-3 [@media(max-height:699px)]:mb-0">
              {mode === 'login' 
                ? "Welcome back" 
                : mode === 'register' 
                  ? "Create your account" 
                  : "Reset your password"}
            </h1>
            <p className="text-base text-ink-500 font-medium [@media(max-height:699px)]:hidden">
              {mode === 'login' 
                ? "Access your Wellmindly student dashboard." 
                : mode === 'register'
                  ? "Start checking in with yourself, at your own pace."
                  : "We'll help you secure your account."}
            </p>
          </div>

          {/* Login Actions Card */}
          <div className="bg-paper p-4 sm:p-8 [@media(max-height:699px)]:p-3 [@media(max-height:600px)_and_(max-width:639px)]:p-2.5! rounded-3xl border border-line-soft">
            <GoogleAuthButtons
              onWebSuccess={handleGoogleSuccess}
              onWebError={() => setGlobalError("Google login widget failed to load.")}
              onNativeClick={handleMobileGoogleLogin}
              onAppleClick={handleAppleLogin}
              submitting={submitting}
              mode={mode}
            />

            <AuthForm
              mode={mode}
              firstName={firstName}
              lastName={lastName}
              email={email}
              password={password}
              otp={otp}
              otpSent={otpSent}
              resetOtpSent={resetOtpSent}
              errors={errors}
              submitting={submitting}
              failedAttempt={failedAttempt}
              onFirstNameChange={(v) => { setFirstName(v); if (errors.firstName) setErrors((p) => ({ ...p, firstName: undefined })); clearGlobal(); }}
              onLastNameChange={(v) => { setLastName(v); if (errors.lastName) setErrors((p) => ({ ...p, lastName: undefined })); clearGlobal(); }}
              onEmailChange={(v) => { setEmail(v); if (errors.email) setErrors((p) => ({ ...p, email: undefined })); if (otpSent) { setOtpSent(false); setOtp(""); } if (resetOtpSent) { setResetOtpSent(false); setOtp(""); } clearGlobal(); }}
              onPasswordChange={(v) => { setPassword(v); if (errors.password) setErrors((p) => ({ ...p, password: undefined })); clearGlobal(); }}
              onOtpChange={(v) => { setOtp(v); if (errors.otp) setErrors((p) => ({ ...p, otp: undefined })); clearGlobal(); }}
              onSubmit={handleSubmit}
              onSwitchMode={handleSwitchMode}
              onSendOtp={handleSendOtp}
              onSendResetOtp={handleSendResetOtp}
            />
          </div>
        </motion.div>
      </div>
    </main>
    </>
  );
}
