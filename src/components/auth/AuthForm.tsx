import { useRef, useEffect } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { Mail, Lock, Shield, User } from "lucide-react";
import { Button, Input, PasswordInput } from "../ui";
import { isNativeApp } from "../../lib/native";

// On the web the legal pages open in a new tab so a half-filled form survives.
// The Android WebView has no tabs: `_blank` there forces a full reload of the
// app at /terms, so in the app they are plain in-app navigations instead
// (the hardware back button returns to the form).
const LEGAL_LINK_TARGET = isNativeApp() ? undefined : "_blank";

export interface AuthFormProps {
  mode: "login" | "register" | "forgot-password";
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  otp: string;
  otpSent: boolean;
  resetOtpSent: boolean;
  errors: { email?: string; password?: string; firstName?: string; lastName?: string; otp?: string };
  submitting: boolean;
  failedAttempt: number;
  onFirstNameChange: (v: string) => void;
  onLastNameChange: (v: string) => void;
  onEmailChange: (v: string) => void;
  onPasswordChange: (v: string) => void;
  onOtpChange: (v: string) => void;
  onSubmit: (ev: FormEvent) => void;
  onSwitchMode: (mode: "login" | "register" | "forgot-password") => void;
  onSendOtp?: () => void;
  onSendResetOtp?: () => void;
}

/** Shown under the password field before any error, so the rule is known before it is broken. */
export const PASSWORD_RULE_HINT = "At least 8 characters.";

const FIELD_ORDER = ["firstName", "lastName", "email", "password", "otp"] as const;

export function AuthForm({
  mode,
  firstName,
  lastName,
  email,
  password,
  otp,
  otpSent,
  resetOtpSent,
  errors,
  submitting,
  failedAttempt,
  onFirstNameChange,
  onLastNameChange,
  onEmailChange,
  onPasswordChange,
  onOtpChange,
  onSubmit,
  onSwitchMode,
  onSendOtp,
  onSendResetOtp,
}: AuthFormProps) {
  const refs = {
    firstName: useRef<HTMLInputElement>(null),
    lastName: useRef<HTMLInputElement>(null),
    email: useRef<HTMLInputElement>(null),
    password: useRef<HTMLInputElement>(null),
    otp: useRef<HTMLInputElement>(null),
  };

  // Depends on failedAttempt alone: re-running on `errors` would steal focus back
  // to the first error while the student is fixing the second.
  useEffect(() => {
    if (failedAttempt === 0) return;
    const first = FIELD_ORDER.find((k) => errors[k]);
    if (first) refs[first].current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failedAttempt]);

  // Once a code has been emailed, the next thing to do is type it. On a phone
  // the new field appears below the fold, so move focus (and the view) there.
  const codeFieldShown = (mode === "register" && otpSent) || (mode === "forgot-password" && resetOtpSent);
  useEffect(() => {
    if (codeFieldShown) refs.otp.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeFieldShown]);

  return (
    <>
      {/* Email & Password Form */}
      <form onSubmit={onSubmit} noValidate className="space-y-4 [@media(max-height:699px)]:space-y-3 [@media(max-height:600px)_and_(max-width:639px)]:space-y-2!">
        {/* Registration First/Last Name Inputs */}
        {mode === 'register' && (
          <div className="flex flex-col sm:flex-row [@media(max-height:699px)]:flex-row gap-4 [@media(max-height:699px)]:gap-2">
            <Input
              ref={refs.firstName}
              label="First Name"
              type="text"
              autoComplete="given-name"
              required
              placeholder="Jane"
              icon={<User className="h-4.5 w-4.5" />}
              error={errors.firstName}
              value={firstName}
              onChange={(e) => onFirstNameChange(e.target.value)}
              className="min-h-11"
              containerClassName="flex-1"
            />

            <Input
              ref={refs.lastName}
              label="Last Name"
              type="text"
              autoComplete="family-name"
              required
              placeholder="Doe"
              icon={<User className="h-4.5 w-4.5" />}
              error={errors.lastName}
              value={lastName}
              onChange={(e) => onLastNameChange(e.target.value)}
              className="min-h-11"
              containerClassName="flex-1"
            />
          </div>
        )}

        {/* Email Address Input */}
        <Input
          ref={refs.email}
          label="Student Email Address"
          type="email"
          autoComplete="email"
          required
          placeholder="you@yourcollege.edu"
          icon={<Mail className="h-4.5 w-4.5" />}
          error={errors.email}
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          className="min-h-11"
        />

        {/* Password Input */}
        {(mode !== 'forgot-password' || resetOtpSent) && (
          <PasswordInput
            ref={refs.password}
            label={mode === 'forgot-password' ? "New Password" : "Password"}
            autoComplete={mode === 'login' ? "current-password" : "new-password"}
            required
            placeholder={mode === 'forgot-password' ? "New password" : "Password"}
            hint={mode === 'login' ? undefined : PASSWORD_RULE_HINT}
            icon={<Lock className="h-4.5 w-4.5" />}
            error={errors.password}
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            className="min-h-11"
          />
        )}

        {/* OTP Input (Shown only when registering/resetting and code has been sent) */}
        {((mode === 'register' && otpSent) || (mode === 'forgot-password' && resetOtpSent)) && (
          <Input
            ref={refs.otp}
            label="Verification Code (6-digit OTP)"
            type="text"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            maxLength={6}
            placeholder="123456"
            hint="6 digits, from the email we just sent."
            icon={<Shield className="h-4.5 w-4.5" />}
            error={errors.otp}
            value={otp}
            onChange={(e) => onOtpChange(e.target.value)}
            className="min-h-11"
          />
        )}

        {/* Submit Button */}
        <Button
          type="submit"
          size="lg"
          fullWidth
          loading={submitting}
          loadingLabel="Working…"
          className="mt-6 [@media(max-height:699px)]:mt-3 [@media(max-height:600px)_and_(max-width:639px)]:mt-2! px-4 sm:px-7"
        >
          {mode === 'login' 
            ? "Sign In" 
            : mode === 'register'
              ? (otpSent ? "Verify and Sign Up" : "Send Verification Code")
              : (resetOtpSent ? "Reset Password" : "Send Reset Code")}
        </Button>

        {/* Legal Agreement Disclaimer */}
        <p className="mt-3 text-center text-2xs text-ink-600 leading-relaxed">
          By continuing, you agree to our{" "}
          <Link
            to="/terms"
            target={LEGAL_LINK_TARGET}
            rel="noreferrer"
            className="font-semibold text-plum-700 underline hover:text-plum-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 rounded-sm"
          >
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link
            to="/privacy"
            target={LEGAL_LINK_TARGET}
            rel="noreferrer"
            className="font-semibold text-plum-700 underline hover:text-plum-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 rounded-sm"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </form>

      {/* Mode Switcher Link */}
      <div className="mt-6 [@media(max-height:699px)]:mt-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-ink-500">
        {mode === 'forgot-password' ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            // xs keeps the small link look; the box is the 44 px touch target.
            className="h-11 min-h-11"
            onClick={() => onSwitchMode('login')}
          >
            Back to Sign In
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            // xs keeps the small link look; the box is the 44 px touch target.
            className="h-11 min-h-11"
            onClick={() => onSwitchMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? "Don't have an account? Sign Up" : "Already have an account? Sign In"}
          </Button>
        )}
        
        {mode === 'register' && otpSent && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            // xs keeps the small link look; the box is the 44 px touch target.
            className="h-11 min-h-11"
            onClick={onSendOtp}
            disabled={submitting}
          >
            Resend Code
          </Button>
        )}

        {mode === 'forgot-password' && resetOtpSent && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            // xs keeps the small link look; the box is the 44 px touch target.
            className="h-11 min-h-11"
            onClick={onSendResetOtp}
            disabled={submitting}
          >
            Resend Code
          </Button>
        )}
        
        {mode === 'login' && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            // xs keeps the small link look; the box is the 44 px touch target.
            className="h-11 min-h-11"
            onClick={() => onSwitchMode('forgot-password')}
          >
            Forgot password?
          </Button>
        )}
      </div>
    </>
  );
}
