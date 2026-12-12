import { useCallback, useEffect, useId, useRef, useState } from "react";
import api from "../../services/api";
import { useToast } from "../ui";
import { cn } from "../../lib/cn";
import { getLocalTimeZone, storedTimeZone } from "../../lib/timezone";
import { safeLocal } from "../../lib/safeStorage";
import {
  SWITCHES,
  quietHoursError,
  type NotificationPreferences,
  type QuietKey,
  type SavableKey,
  type SwitchKey,
} from "../../lib/notificationPrefs";

/* ============================================================================
   Notification settings (BACKLOG N-06, wave 1), shown in Profile.

   Reads and writes the student's switches on the server:
     GET   /notifications/preferences  -> { preferences }
     PATCH /notifications/preferences  <- any subset of the fields
   (backend src/routes/notifications.ts). Each change is saved on its own,
   shown at once, and rolled back if the save fails.

   Shown here: the two groups the server sends today or is about to
   (sessionReminders, talkReplies) and quiet hours. The daily check-in
   reminder (dailyCheckIn, dailyReminderTime) is wave 2, and quizNudges has
   no sender yet, so neither is offered. Nothing here asks the phone for
   permission to notify; that is N-05.

   A 401 is handled by the api interceptor (session expiry flow), so no toast.
   ========================================================================= */

const SAVED = "Saved.";
const SAVE_FAILED = "Couldn't save that. Check your connection and try again.";

const statusOf = (err: unknown) => (err as { response?: { status?: number } })?.response?.status;

type Load = "loading" | "ready" | "error";

export function NotificationSettings() {
  const { toast } = useToast();
  const [load, setLoad] = useState<Load>("loading");
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [saving, setSaving] = useState<Partial<Record<SavableKey, boolean>>>({});
  const [draft, setDraft] = useState<{ quietHoursStart: string; quietHoursEnd: string }>({
    quietHoursStart: "",
    quietHoursEnd: "",
  });
  const [quietError, setQuietError] = useState<string | null>(null);
  // Saves in flight, per field: a second change to the same field waits.
  const inFlight = useRef<Set<SavableKey>>(new Set());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Called from the effect (state starts as "loading") and from Try again.
  const fetchPrefs = useCallback(async () => {
    try {
      const res = await api.get("/notifications/preferences");
      const p = res?.data?.preferences as NotificationPreferences | undefined;
      if (!mounted.current) return;
      if (!p || typeof p.sessionReminders !== "boolean") throw new Error("Unexpected response");
      setPrefs(p);
      setDraft({ quietHoursStart: p.quietHoursStart, quietHoursEnd: p.quietHoursEnd });
      setLoad("ready");
    } catch {
      if (mounted.current) setLoad("error");
    }
  }, []);

  useEffect(() => {
    fetchPrefs();
  }, [fetchPrefs]);

  const deviceZone = getLocalTimeZone();
  // The zone the server uses for quiet hours: the saved one, else the account's
  // (when the signed-in user carries one). Neither: this device's, which the
  // next save sends.
  const accountZone = accountTimeZone();
  const effectiveZone = prefs?.timezone ?? accountZone ?? null;
  const zoneLabel = effectiveZone ?? (deviceZone ? `${deviceZone} (from this device)` : null);
  // After travel: offer to switch to this device's zone.
  const offerDeviceZone = Boolean(effectiveZone && deviceZone && deviceZone !== effectiveZone);
  // Sent with a change while the server has no saved zone, so the shown zone stays true.
  const rideAlongZone = accountZone ?? deviceZone;

  /**
   * Save one field. `optimistic` is applied at once; on failure the field goes
   * back to `previous`. The time zone rides along only when the server has none.
   */
  const save = async <K extends SavableKey>(key: K, value: NotificationPreferences[K], previous: NotificationPreferences[K]) => {
    if (!prefs || inFlight.current.has(key)) return;
    inFlight.current.add(key);
    setSaving((s) => ({ ...s, [key]: true }));
    setPrefs((p) => (p ? { ...p, [key]: value } : p));

    const body: Partial<NotificationPreferences> = { [key]: value };
    if (key !== "timezone" && prefs.timezone == null && rideAlongZone) body.timezone = rideAlongZone;

    try {
      const res = await api.patch("/notifications/preferences", body);
      const p = res?.data?.preferences as NotificationPreferences | undefined;
      if (!mounted.current) return;
      if (p && typeof p.sessionReminders === "boolean") {
        setPrefs(p);
        if (key === "quietHoursStart" || key === "quietHoursEnd") {
          setDraft((d) => ({ ...d, [key]: p[key] }));
        }
      }
      toast(SAVED, { tone: "success" });
    } catch (err) {
      if (!mounted.current) return;
      setPrefs((p) => (p ? { ...p, [key]: previous } : p));
      if (key === "quietHoursStart" || key === "quietHoursEnd") {
        setDraft((d) => ({ ...d, [key]: previous as string }));
      }
      // A 401 already signs the student out (services/api.ts): no toast on top.
      if (statusOf(err) !== 401) toast(SAVE_FAILED, { tone: "error" });
    } finally {
      inFlight.current.delete(key);
      if (mounted.current) setSaving((s) => ({ ...s, [key]: false }));
    }
  };

  const toggle = (key: SwitchKey) => {
    if (!prefs) return;
    save(key, !prefs[key], prefs[key]);
  };

  const commitQuiet = (key: QuietKey) => {
    if (!prefs) return;
    const value = draft[key];
    if (value === prefs[key]) {
      setQuietError(null);
      return;
    }
    const start = key === "quietHoursStart" ? value : prefs.quietHoursStart;
    const end = key === "quietHoursEnd" ? value : prefs.quietHoursEnd;
    const problem = quietHoursError(start, end);
    setQuietError(problem);
    if (problem) return;
    save(key, value, prefs[key]);
  };

  return (
    <div aria-busy={load === "loading"}>
      <p className="px-4 py-3 text-xs leading-relaxed text-ink-600">
        Phone notifications are coming in a later app update. Your choices are saved now.
      </p>

      {load === "loading" && (
        <p className="px-4 pb-4 text-sm text-ink-500" role="status">
          Loading your notification settings…
        </p>
      )}

      {load === "error" && (
        <div className="flex min-h-14 items-center gap-3 px-4 py-2 text-sm" role="alert">
          <span className="min-w-0 flex-1 text-ink-700">We couldn't load your notification settings.</span>
          <button
            type="button"
            onClick={() => {
              setLoad("loading");
              fetchPrefs();
            }}
            className="min-h-11 shrink-0 cursor-pointer rounded-xl border border-ink-200 bg-card px-4 text-sm font-semibold text-ink-800 hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
          >
            Try again
          </button>
        </div>
      )}

      {load === "ready" && prefs && (
        <div className="divide-y divide-line border-t border-line">
          {SWITCHES.map((s) => (
            <SwitchRow
              key={s.key}
              label={s.label}
              hint={s.hint}
              checked={prefs[s.key]}
              busy={Boolean(saving[s.key])}
              onToggle={() => toggle(s.key)}
            />
          ))}

          <QuietHours
            start={draft.quietHoursStart}
            end={draft.quietHoursEnd}
            zoneLabel={zoneLabel}
            deviceZone={offerDeviceZone ? deviceZone! : null}
            zoneBusy={Boolean(saving.timezone)}
            onUseDeviceZone={() => {
              if (prefs && deviceZone) save("timezone", deviceZone, prefs.timezone);
            }}
            error={quietError}
            busy={Boolean(saving.quietHoursStart || saving.quietHoursEnd)}
            onChange={(key, value) => {
              setDraft((d) => ({ ...d, [key]: value }));
              if (quietError) setQuietError(null);
            }}
            onCommit={commitQuiet}
          />
        </div>
      )}
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  busy,
  onToggle,
}: {
  label: string;
  hint: string;
  checked: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-2 text-sm">
      <span className="min-w-0 flex-1">
        <span id={`${id}-label`} className="block font-semibold text-ink-900">
          {label}
        </span>
        <span id={`${id}-hint`} className="block text-xs text-ink-500">
          {hint}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        aria-busy={busy || undefined}
        onClick={() => {
          if (!busy) onToggle();
        }}
        className="group inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
      >
        <span
          aria-hidden="true"
          className={cn(
            "relative inline-block h-6 w-11 rounded-full border motion-safe:transition-colors",
            checked ? "border-plum-600 bg-plum-600" : "border-ink-300 bg-ink-200",
            busy && "opacity-70",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 left-0.5 h-[1.125rem] w-[1.125rem] rounded-full bg-card shadow-sm motion-safe:transition-transform",
              checked && "translate-x-5",
            )}
          />
        </span>
        <span className="sr-only">{checked ? "On" : "Off"}</span>
      </button>
    </div>
  );
}

function QuietHours({
  start,
  end,
  zoneLabel,
  deviceZone,
  zoneBusy,
  onUseDeviceZone,
  error,
  busy,
  onChange,
  onCommit,
}: {
  start: string;
  end: string;
  zoneLabel: string | null;
  /** Set when this device's zone differs from the saved one. */
  deviceZone: string | null;
  zoneBusy: boolean;
  onUseDeviceZone: () => void;
  error: string | null;
  busy: boolean;
  onChange: (key: QuietKey, value: string) => void;
  onCommit: (key: QuietKey) => void;
}) {
  const id = useId();
  const field = (key: QuietKey, label: string, value: string) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-ink-700">
      {label}
      <input
        type="time"
        step={60}
        value={value}
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        onChange={(e) => onChange(key, e.target.value)}
        onBlur={() => onCommit(key)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onCommit(key);
        }}
        className="min-h-11 w-full rounded-xl border border-ink-200 bg-card px-3 text-base font-normal text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 disabled:opacity-70"
      />
    </label>
  );

  return (
    <fieldset className="px-4 py-3 text-sm">
      <legend className="sr-only">Quiet hours</legend>
      <span aria-hidden="true" className="block font-semibold text-ink-900">
        Quiet hours
      </span>
      <span id={`${id}-hint`} className="block text-xs text-ink-500">
        No non-urgent notifications between these times. Session bookings, changes and reminders still come through.
        {zoneLabel ? ` Time zone: ${zoneLabel}.` : ""}
      </span>
      {deviceZone && (
        <button
          type="button"
          onClick={onUseDeviceZone}
          disabled={zoneBusy}
          className="mt-1 inline-flex min-h-11 cursor-pointer items-center rounded-lg px-1 text-xs font-semibold text-plum-700 underline underline-offset-2 hover:text-plum-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 disabled:opacity-70"
        >
          Use {deviceZone}
        </button>
      )}
      <div className="mt-2 flex gap-3">
        {field("quietHoursStart", "From", start)}
        {field("quietHoursEnd", "To", end)}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 text-xs font-semibold text-coral-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** The time zone on the stored signed-in user, when it is a real choice. */
function accountTimeZone(): string | undefined {
  try {
    const raw = safeLocal.get("user");
    return raw ? storedTimeZone(JSON.parse(raw) as { timezone?: unknown }) : undefined;
  } catch {
    return undefined;
  }
}
