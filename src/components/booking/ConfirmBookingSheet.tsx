import { AlertCircle, CalendarCheck } from "lucide-react";
import { cn } from "../../lib/cn";
import { Avatar, Button, Sheet } from "../ui";
import { formatClockRange, formatDay, zoneLabel } from "./time";
import type { Counselor, SlotOption } from "./types";

/* ============================================================================
   ConfirmBookingSheet
   ----------------------------------------------------------------------------
   The one question before anything is booked: this time, with this person?
   When the student left the counselor on Any, the first free counselor is
   proposed and the others are one tap away, so "Any" never means "someone you
   cannot see".
   ========================================================================= */

export interface ConfirmBookingSheetProps {
  open: boolean;
  slot: SlotOption | null;
  /** Counselors free at this time. */
  freeCounselors: Counselor[];
  counselorId: string | null;
  /** Fallback label when the directory did not load. */
  onChooseCounselor: (id: string) => void;
  error: string | null;
  submitting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmBookingSheet({
  open,
  slot,
  freeCounselors,
  counselorId,
  onChooseCounselor,
  error,
  submitting,
  onConfirm,
  onClose,
}: ConfirmBookingSheetProps) {
  const chosen = freeCounselors.find((c) => c.id === counselorId) ?? null;

  return (
    <Sheet
      open={open && slot !== null}
      onClose={onClose}
      title="Confirm your session"
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Not yet
          </Button>
          <Button
            onClick={onConfirm}
            loading={submitting}
            loadingLabel="Booking your session"
            disabled={!counselorId}
            data-autofocus
          >
            Confirm booking
          </Button>
        </div>
      }
    >
      {slot && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-plum-100 bg-plum-50 px-4 py-3">
            <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-plum-600" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-plum-900">{formatDay(slot.startTime)}</p>
              <p className="text-sm text-plum-800">
                {formatClockRange(slot.startTime, slot.endTime)}{" "}
                <span className="text-xs text-plum-700">({zoneLabel()})</span>
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-2xs font-bold uppercase tracking-wide text-ink-500">With</p>
            {freeCounselors.length > 1 ? (
              <div role="radiogroup" aria-label="Counselor" className="flex flex-wrap gap-2">
                {freeCounselors.map((c) => {
                  const selected = c.id === counselorId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onChooseCounselor(c.id)}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition-colors",
                        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
                        selected
                          ? "border-plum-600 bg-plum-600 text-plum-50"
                          : "border-ink-200 bg-card text-ink-800 hover:border-plum-300",
                      )}
                    >
                      <Avatar src={c.avatarUrl} name={c.name} size="xs" />
                      {c.name}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                {chosen && <Avatar src={chosen.avatarUrl} name={chosen.name} size="sm" />}
                <p className="text-sm font-semibold text-ink-900">{chosen?.name ?? "A counselor"}</p>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-coral-200 bg-coral-50 p-3 text-xs text-coral-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-coral-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
