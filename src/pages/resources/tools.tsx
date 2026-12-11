import { useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Check, Copy, Printer, RotateCcw } from "lucide-react";
import { Button } from "../../components/ui";
import { cn } from "../../lib/cn";
import { isNativeApp } from "../../lib/native";
import { trackEvent } from "../../lib/analytics";
import { ANGLES, GROUNDING, MYTHS, PLAN_STEPS, QUESTS } from "./content";

/* ============================================================================
   Self-help tools on the public Resources page.
   Nothing typed or ticked here is stored, sent to the API or sent to
   analytics: state lives in React only and is gone when the page closes.
   The one exception is BoxBreathing's `breathing_completed`, a bare count
   (no params) sent once per run after one full box, and only with consent.
   ========================================================================= */

const PHASES = ["Breathe in", "Hold", "Breathe out", "Hold"] as const;
const PHASE_MS = 4000;

export function BoxBreathing() {
  const reduce = useReducedMotion();
  const [running, setRunning] = useState(false);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!running) return;
    // Counted here, not inside the setPhase updater: React may run an updater
    // twice, and the event must go out once per run.
    let steps = 0;
    const t = window.setInterval(() => {
      steps += 1;
      if (steps === PHASES.length) trackEvent("breathing_completed");
      setPhase((p) => (p + 1) % PHASES.length);
    }, PHASE_MS);
    return () => window.clearInterval(t);
  }, [running]);

  const toggle = () => {
    setPhase(0);
    setRunning((r) => !r);
  };

  // In = grow, hold = stay, out = shrink, hold = stay small.
  const big = running && (phase === 0 || phase === 1);
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative grid h-40 w-40 place-items-center" aria-hidden="true">
        <div
          className={cn(
            "absolute inset-0 rounded-full bg-teal-100",
            !reduce && "transition-transform ease-in-out",
            big ? "scale-100" : "scale-[0.62]",
          )}
          style={reduce ? undefined : { transitionDuration: `${PHASE_MS}ms` }}
        />
        <div className="absolute inset-0 rounded-full border-2 border-teal-300" />
      </div>
      <p className="font-display text-lg font-semibold text-teal-800" aria-live="polite">
        {running ? PHASES[phase] : "Ready?"}
      </p>
      <Button size="sm" variant={running ? "secondary" : "primary"} onClick={toggle} aria-pressed={running}>
        {running ? "Stop" : "Start"}
      </Button>
    </div>
  );
}

export function Grounding() {
  const [done, setDone] = useState<boolean[]>(() => GROUNDING.map(() => false));
  return (
    <ol className="space-y-2">
      {GROUNDING.map((item, i) => (
        <li key={item}>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-ink-200/70 bg-card px-3 py-2 text-sm text-ink-700 has-[:checked]:border-teal-300 has-[:checked]:bg-teal-50">
            <input
              type="checkbox"
              className="h-4 w-4 accent-teal-700"
              checked={done[i]}
              onChange={() => setDone((d) => d.map((v, k) => (k === i ? !v : v)))}
            />
            <span className={cn(done[i] && "text-ink-500 line-through")}>{item}</span>
          </label>
        </li>
      ))}
    </ol>
  );
}

export function ThoughtCheck() {
  const base = useId();
  const [angle, setAngle] = useState<string | null>(null);
  const next = useRef(0);
  const fields = [
    { label: "What happened?", placeholder: "Just the facts, like a camera would see it" },
    { label: "What did I tell myself?", placeholder: "The thought that showed up" },
    { label: "What did I feel or do?", placeholder: "Feelings, body, actions" },
  ];
  return (
    <div className="flex flex-col gap-3">
      {fields.map((f, i) => (
        <div key={f.label}>
          <label htmlFor={`${base}-${i}`} className="mb-1 block text-sm font-semibold text-ink-800">
            {f.label}
          </label>
          <textarea
            id={`${base}-${i}`}
            rows={2}
            placeholder={f.placeholder}
            autoComplete="off"
            className="w-full rounded-xl border border-ink-200 bg-card px-3 py-2 text-sm text-ink-800 placeholder:text-ink-400 focus-visible:border-plum-400 focus-visible:outline-2 focus-visible:outline-plum-300"
          />
        </div>
      ))}
      <Button
        size="sm"
        variant="secondary"
        className="self-start"
        onClick={() => {
          setAngle(ANGLES[next.current % ANGLES.length]);
          next.current += 1;
        }}
      >
        Give me a new angle
      </Button>
      <p className="min-h-6 font-display text-base font-semibold text-plum-700" aria-live="polite">
        {angle}
      </p>
    </div>
  );
}

export function MythCards() {
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {MYTHS.map((m, i) => {
        const isOpen = open.has(i);
        return (
          <button
            key={m.myth}
            type="button"
            aria-expanded={isOpen}
            onClick={() =>
              setOpen((s) => {
                const n = new Set(s);
                if (n.has(i)) n.delete(i);
                else n.add(i);
                return n;
              })
            }
            className={cn(
              "flex min-h-44 flex-col rounded-2xl border p-4 text-left transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
              isOpen ? "border-teal-200 bg-teal-50" : "border-plum-200/70 bg-plum-50 hover:bg-plum-100/70",
            )}
          >
            <span className={cn("text-2xs font-bold uppercase tracking-wider", isOpen ? "text-teal-700" : "text-plum-600")}>
              {isOpen ? "Fact" : "Myth"}
            </span>
            <span className="mt-2 text-sm leading-relaxed text-ink-800">
              {isOpen ? m.fact : `“${m.myth}”`}
            </span>
            <span className="mt-auto pt-3 text-xs font-semibold text-ink-600">
              {isOpen ? "Tap to see the myth" : "Tap for the fact"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function MiniQuests() {
  const [done, setDone] = useState<boolean[]>(() => QUESTS.map(() => false));
  const count = done.filter(Boolean).length;
  return (
    <div className="rounded-2xl border border-gold-200/70 bg-gold-50 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-lg font-semibold text-ink-900">This week's mini quests</h3>
        <span className="text-sm font-semibold text-gold-800" aria-live="polite">
          {count} of {QUESTS.length} done{count === QUESTS.length ? ". Nice work." : ""}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-600">Tick them off as you go. Nothing is saved or sent anywhere.</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {QUESTS.map((q, i) => (
          <li key={q}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-card px-3 py-2 text-sm text-ink-700">
              <input
                type="checkbox"
                className="h-4 w-4 accent-teal-700"
                checked={done[i]}
                onChange={() => setDone((d) => d.map((v, k) => (k === i ? !v : v)))}
              />
              <span className={cn(done[i] && "text-ink-500 line-through")}>{q}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function SafetyPlan() {
  const base = useId();
  const [values, setValues] = useState<string[]>(() => PLAN_STEPS.map(() => ""));
  const [msg, setMsg] = useState("");
  const msgTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(msgTimer.current), []);

  const say = (t: string) => {
    setMsg(t);
    window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(""), 3500);
  };

  const asText = () =>
    "My safety plan\n\n" +
    PLAN_STEPS.map((s, i) => `${i + 1}. ${s.label}\n${values[i].trim() || "-"}`).join("\n\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText());
      say("Copied. Paste it into your notes.");
    } catch {
      say("Could not copy. Select the text and copy it.");
    }
  };

  // Prints only the plan, in a blank window, so the rest of the page stays off the paper.
  const print = () => {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) {
      say("Your browser blocked the print window. Use Copy as text instead.");
      return;
    }
    const body = PLAN_STEPS.map(
      (s, i) =>
        `<h2>${i + 1}. ${escapeHtml(s.label)}</h2><p>${escapeHtml(values[i].trim() || " ").replace(/\n/g, "<br>")}</p>`,
    ).join("");
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>My safety plan</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:640px;margin:32px auto;padding:0 16px}h1{font-size:22px}h2{font-size:15px;margin:20px 0 4px}p{min-height:40px;border-bottom:1px solid;padding-bottom:8px;margin:0}</style></head><body><h1>My safety plan</h1>${body}<p style="border:0;margin-top:24px;font-size:12px">If you are in danger, call your local emergency number. Helplines: wellmindly.com/crisis</p></body></html>`,
    );
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <div className="rounded-2xl border border-ink-200/70 bg-card p-5 shadow-xs sm:p-7">
      <h3 className="font-display text-xl font-semibold text-ink-900">My safety plan</h3>
      <p className="mt-1 text-sm text-ink-600">
        If it feels like too much to do alone, do it with someone you trust. Stop and come back whenever you like.
      </p>
      <ol className="mt-5 space-y-4">
        {PLAN_STEPS.map((s, i) => (
          <li key={s.label} className="flex gap-3">
            <span
              className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-plum-100 text-sm font-bold text-plum-700"
              aria-hidden="true"
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <label htmlFor={`${base}-${i}`} className="block text-sm font-semibold text-ink-900">
                {s.label}
              </label>
              <p id={`${base}-${i}-hint`} className="text-xs text-ink-600">
                {s.hint}
              </p>
              <textarea
                id={`${base}-${i}`}
                aria-describedby={`${base}-${i}-hint`}
                rows={3}
                autoComplete="off"
                value={values[i]}
                onChange={(e) => setValues((v) => v.map((x, k) => (k === i ? e.target.value : x)))}
                className="mt-2 w-full rounded-xl border border-ink-200 bg-paper px-3 py-2 text-sm text-ink-800 focus-visible:border-plum-400 focus-visible:outline-2 focus-visible:outline-plum-300"
              />
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap gap-2">
        {/* The Android/iOS web view cannot open a print window; copy works everywhere. */}
        {!isNativeApp() && (
          <Button size="sm" onClick={print} leadingIcon={<Printer className="h-4 w-4" />}>
            Print or save as PDF
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={copy} leadingIcon={<Copy className="h-4 w-4" />}>
          Copy as text
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setValues(PLAN_STEPS.map(() => ""));
            say("Cleared");
          }}
          leadingIcon={<RotateCcw className="h-4 w-4" />}
        >
          Clear
        </Button>
      </div>
      <p className="mt-2 flex min-h-6 items-center gap-1.5 text-sm font-semibold text-teal-700" role="status">
        {msg && <Check className="h-4 w-4" aria-hidden="true" />}
        {msg}
      </p>
    </div>
  );
}
