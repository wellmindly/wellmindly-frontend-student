import { useState } from "react";
import api, { apiErrorMessage } from "../../services/api";
import { SLOW_REQUEST_TIMEOUT_MS } from "../../services/requestTimeouts";
import { Button, ConfirmSheet, Input, Sheet } from "../ui";

export const OTP_RATE_LIMIT_MESSAGE = "Too many codes requested. Please wait 15 minutes and try again.";

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } })?.response?.status;

interface DeleteAccountFlowProps {
  open: boolean;
  email: string;
  onClose: () => void;
  /** Called once the account is gone (deleted, or already gone: 404). */
  onDeleted: () => void;
}

/**
 * In-app account deletion. A stolen token alone must not be enough to erase an
 * account, so this uses the same email-code flow as the /delete-account page:
 * confirm, send a code to the account email, enter it, delete.
 */
export function DeleteAccountFlow({ open, email, onClose, onDeleted }: DeleteAccountFlowProps) {
  const [step, setStep] = useState<"confirm" | "code">("confirm");
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setStep("confirm");
    setCode("");
    setError(null);
  };
  const close = () => {
    reset();
    onClose();
  };

  const sendCode = async () => {
    setSending(true);
    setError(null);
    try {
      await api.post("/auth/delete-account/send-otp", { email: email.trim().toLowerCase() }, { timeout: SLOW_REQUEST_TIMEOUT_MS });
      setStep("code");
    } catch (err) {
      setError(
        statusOf(err) === 429
          ? OTP_RATE_LIMIT_MESSAGE
          : apiErrorMessage(err, "We couldn't send a code. Nothing was removed. Please try again."),
      );
    } finally {
      setSending(false);
    }
  };

  const confirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 6) {
      setError("Enter the 6-digit code we emailed you.");
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await api.post("/auth/delete-account/confirm", {
        email: email.trim().toLowerCase(),
        otp: code.trim(),
      });
      reset();
      onDeleted();
    } catch (err) {
      if (statusOf(err) === 404) {
        reset();
        onDeleted();
        return;
      }
      setError(apiErrorMessage(err, "We couldn't delete your account. Nothing was removed. Please check the code and try again."));
    } finally {
      setDeleting(false);
    }
  };

  if (step === "confirm") {
    return (
      <ConfirmSheet
        open={open}
        onClose={close}
        onConfirm={sendCode}
        title="Permanently Delete Account?"
        description={
          <>
            This will permanently delete your account, emotional check-in history, quiz results, and all personal
            data. This action cannot be reversed. To make sure it's you, we'll email a code to {email}.
            {error && (
              <span role="alert" className="mt-2 block font-medium text-danger">
                {error}
              </span>
            )}
          </>
        }
        confirmLabel="Email me a code"
        cancelLabel="Keep My Account"
        destructive
        loading={sending}
      />
    );
  }

  return (
    <Sheet
      open={open}
      onClose={close}
      title="Enter your code"
      description={`We sent a 6-digit code to ${email}. It expires in 15 minutes.`}
      size="sm"
      dismissOnScrimClick={!deleting}
    >
      <form onSubmit={confirmDelete} className="flex flex-col gap-4">
        <Input
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          error={error}
          data-autofocus
        />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button type="button" variant="ghost" onClick={sendCode} loading={sending} disabled={deleting}>
            Send a new code
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="ghost" onClick={close} disabled={deleting}>
              Keep My Account
            </Button>
            <Button type="submit" variant="danger" loading={deleting}>
              Delete My Account
            </Button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
