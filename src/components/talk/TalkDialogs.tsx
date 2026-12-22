import { LifeBuoy, LogIn } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button, Sheet, ConfirmSheet } from "../ui";
import { endSession, useSessionHeld, useSessionHold } from "../../lib/sessionExpiry";

interface CrisisModalProps {
  isOpen: boolean;
  onClose: () => void;
  crisisAlertMessage: string;
}

export function CrisisModal({
  isOpen,
  onClose,
  crisisAlertMessage,
}: CrisisModalProps) {
  const navigate = useNavigate();
  // While this is open, a session that ends must not swap it for the sign-in page.
  useSessionHold(isOpen);

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title="Before you go back"
      size="sm"
      dismissOnScrimClick={false}
      footer={
        <div className="flex flex-col gap-2">
          <Button
            fullWidth
            variant="primary"
            leadingIcon={<LifeBuoy className="w-4 h-4" />}
            onClick={() => {
              onClose();
              navigate("/crisis");
            }}
          >
            See who you can talk to now
          </Button>
          <Button fullWidth variant="ghost" onClick={onClose}>
            Back to the board
          </Button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-ink-700">
        {crisisAlertMessage ||
          "What you wrote has been kept off the board for now, and someone on our team will read it. That review is not instant, and we are not an emergency service - so if you need help sooner, the people on the next page can talk to you today."}
      </p>
    </Sheet>
  );
}

interface TalkAlertDialogProps {
  customAlert: {
    show: boolean;
    type: string;
    targetId?: string;
    message: string;
  };
  onClose: () => void;
  onConfirm: () => void;
}

export function TalkAlertDialog({
  customAlert,
  onClose,
  onConfirm,
}: TalkAlertDialogProps) {
  const isConfirm = customAlert.type.startsWith("confirm");
  const sessionHeld = useSessionHeld();

  if (customAlert.type === "session-ended") {
    // Sign-in ends the session the normal way (the note or reply is kept as a
    // draft). Not offered while crisis support is on screen.
    return (
      <Sheet
        open={customAlert.show}
        onClose={onClose}
        title="Sign in again"
        size="sm"
        footer={
          <div className="flex flex-col gap-2">
            {!sessionHeld && (
              <Button
                fullWidth
                variant="primary"
                leadingIcon={<LogIn className="w-4 h-4" />}
                onClick={() => {
                  onClose();
                  endSession();
                }}
              >
                Sign in
              </Button>
            )}
            <Button fullWidth variant="ghost" onClick={onClose}>
              {sessionHeld ? "Okay" : "Not now"}
            </Button>
          </div>
        }
      >
        <p className="text-sm leading-relaxed text-ink-700">{customAlert.message}</p>
      </Sheet>
    );
  }

  if (isConfirm) {
    const isHide = customAlert.type === "confirm-hide-note" || customAlert.type === "confirm-hide-reply";
    const title =
      customAlert.type === "confirm-report"
        ? "Report this note?"
        : customAlert.type === "confirm-report-reply"
        ? "Report this reply?"
        : customAlert.type === "confirm-delete"
        ? "Delete your note?"
        : customAlert.type === "confirm-delete-reply"
        ? "Delete your reply?"
        : isHide
        ? "Hide notes from this person?"
        : "Confirm action";

    const confirmLabel = isHide
      ? "Hide"
      : customAlert.type === "confirm-report" || customAlert.type === "confirm-report-reply"
      ? "Report it"
      : "Delete it";

    return (
      <ConfirmSheet
        open={customAlert.show}
        onClose={onClose}
        onConfirm={onConfirm}
        title={title}
        description={customAlert.message}
        confirmLabel={confirmLabel}
        cancelLabel="Cancel"
        // Hiding is undone from Hidden people, so it is not styled as destructive.
        destructive={!isHide}
      />
    );
  }

  return (
    <Sheet
      open={customAlert.show}
      onClose={onClose}
      title="Something went wrong"
      size="sm"
      footer={
        <Button fullWidth variant="ghost" onClick={onClose}>
          Okay
        </Button>
      }
    >
      <p className="text-sm leading-relaxed text-ink-700">{customAlert.message}</p>
    </Sheet>
  );
}
