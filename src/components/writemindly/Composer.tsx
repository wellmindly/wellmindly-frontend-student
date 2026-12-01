import { useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "../../lib/cn";

/** About five lines at text-base / leading-6, plus the field's padding. */
export const COMPOSER_MAX_HEIGHT = 5 * 24 + 16;

/** Desktop: Enter sends. Touch devices: Enter is a newline and the button sends. */
export function enterSendsMessage(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return !window.matchMedia("(pointer: coarse)").matches;
}

interface ComposerProps {
  /** Return true if the message was accepted, so the field can clear. */
  onSend: (text: string) => boolean;
  sending: boolean;
  /** Keyboard is up: the safe-area gap is not needed above it. */
  keyboardOpen: boolean;
  /** Rendered just above the field (the low-quota hint). */
  notice?: ReactNode;
}

export function Composer({ onSend, sending, keyboardOpen, notice }: ComposerProps) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const canSend = !sending && value.trim().length > 0;

  // Grow with the text up to ~5 lines, then scroll inside the field.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT)}px`;
    el.style.overflowY = el.scrollHeight > COMPOSER_MAX_HEIGHT ? "auto" : "hidden";
  }, [value]);

  const submit = () => {
    if (!canSend) return;
    if (onSend(value)) {
      setValue("");
      // Keep the keyboard up so they can keep writing.
      ref.current?.focus({ preventScroll: true });
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    if (enterSendsMessage()) {
      e.preventDefault();
      submit();
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit();
  };

  return (
    <div
      className={cn(
        "shrink-0 px-3 pt-2",
        keyboardOpen ? "pb-2" : "pb-[max(0.75rem,var(--safe-area-bottom))] md:pb-3",
      )}
    >
      <div className="mx-auto w-full max-w-[45rem]">
        {notice}
        <form
          onSubmit={onSubmit}
          className="flex items-end gap-1 rounded-3xl border border-ink-200 bg-card py-1.5 pl-4 pr-1.5 shadow-sm focus-within:border-plum-400"
        >
          <label htmlFor={id} className="sr-only">
            Your message
          </label>
          <textarea
            id={id}
            ref={ref}
            rows={1}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="What's on your mind?"
            autoComplete="off"
            autoCapitalize="sentences"
            className="min-w-0 flex-1 resize-none border-none bg-transparent py-2 text-base leading-6 text-ink-900 outline-hidden placeholder:text-ink-500"
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={!canSend}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-plum-600 text-plum-50 transition-colors hover:bg-plum-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600 disabled:cursor-not-allowed disabled:bg-ink-100 disabled:text-ink-400"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
