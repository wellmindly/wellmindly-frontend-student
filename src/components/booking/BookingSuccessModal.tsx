import { CheckCircle2, Video } from "lucide-react";
import { Button, Sheet, buttonClasses } from "../ui";
import { formatClockRange, formatDay, zoneLabel } from "./time";
import type { Counselor } from "./types";
import { safeMeetingUrl } from "./upcoming";

export interface BookingSuccessModalProps {
  bookingSuccess: any | null;
  counselors: Counselor[];
  selectedCounselor: Counselor | null;
  onClose: () => void;
}

/** The room opens 10 minutes before the start; this is where My sessions flips to Join. */
const JOIN_LEAD_MS = 10 * 60 * 1000;

export function BookingSuccessModal({
  bookingSuccess,
  counselors,
  selectedCounselor,
  onClose,
}: BookingSuccessModalProps) {
  const counselorName =
    counselors.find((c) => c.id === bookingSuccess?.counselorId)?.name || selectedCounselor?.name;
  const startsSoon =
    bookingSuccess && new Date(bookingSuccess.startTime).getTime() - Date.now() <= JOIN_LEAD_MS;

  return (
    <Sheet
      open={bookingSuccess !== null}
      onClose={onClose}
      title="Session confirmed"
      description="A confirmation email is on its way to your inbox."
      size="sm"
      footer={
        <div className="flex flex-col gap-2">
          {startsSoon && safeMeetingUrl(bookingSuccess?.meetingLink) && (
            <a
              href={safeMeetingUrl(bookingSuccess?.meetingLink) ?? undefined}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses("primary", "md", "w-full")}
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              Join
            </a>
          )}
          <Button variant={startsSoon ? "ghost" : "primary"} fullWidth onClick={onClose} data-autofocus>
            View my sessions
          </Button>
        </div>
      }
    >
      {bookingSuccess && (
        <div className="space-y-4 pt-1">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-sage-100 text-sage-600">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-bold text-ink-900">{formatDay(bookingSuccess.startTime)}</p>
              <p className="text-ink-800">
                {formatClockRange(bookingSuccess.startTime, bookingSuccess.endTime ?? bookingSuccess.startTime)}{" "}
                <span className="text-xs text-ink-600">({zoneLabel()})</span>
              </p>
              {counselorName && <p className="text-ink-600">with {counselorName}</p>}
            </div>
          </div>

          <p className="rounded-2xl border border-ink-200/80 bg-paper p-3 text-xs text-ink-700">
            {startsSoon
              ? "Your session is about to start. Join below, or any time from My sessions."
              : "Your join link will be in My sessions. It opens 10 minutes before the start."}
          </p>
        </div>
      )}
    </Sheet>
  );
}
