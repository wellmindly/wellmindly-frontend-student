import { forwardRef, useCallback, useLayoutEffect, useRef, useState } from "react";
import type { Ref } from "react";
import { motion } from "framer-motion";
import { ArrowDown, Copy, LogIn, RotateCw, Sparkles } from "lucide-react";
import { cn } from "../../lib/cn";
import { useOptionalToast } from "../ui/Toast";
import { CrisisHelplineCard } from "./CrisisHelplineCard";
import { endSession, useSessionHeld } from "../../lib/sessionExpiry";
import { isNearBottom, scrollToBottom } from "./scroll";
import { STARTERS, type ChatMessage } from "./types";

interface MessageListProps {
  messages: ChatMessage[];
  isLoading: boolean;
  returning: boolean;
  onStarter: (prompt: string) => void;
  /** Starters are hidden (for example today's messages are used up). */
  hideStarters?: boolean;
  onRetry: (id: string) => void;
}

const timeFormat: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };

/** WriteMindly's mark beside its replies, so they read as a reply and not as page copy. */
function BotAvatar() {
  return (
    <span
      aria-hidden="true"
      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-plum-100 text-plum-700"
    >
      <Sparkles className="h-4 w-4" />
    </span>
  );
}

/** Copies one reply. Clipboard access can be refused (permissions, non-secure page), so say so instead of failing silently. */
function CopyReplyButton({ text }: { text: string }) {
  const toasts = useOptionalToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toasts?.toast("Copied", { tone: "success", duration: 2000 });
    } catch {
      toasts?.toast("We couldn't copy that. You can select the text and copy it instead.", { tone: "error" });
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label="Copy this reply"
      className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-ink-600 hover:bg-ink-50 hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
    >
      <Copy className="h-4 w-4" aria-hidden="true" />
      Copy
    </button>
  );
}

export const MessageList = forwardRef<HTMLDivElement, MessageListProps>(function MessageList(
  { messages, isLoading, returning, onStarter, hideStarters = false, onRetry },
  forwardedRef,
) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const nearBottom = useRef(true);
  const seenCount = useRef(0);
  const [showJump, setShowJump] = useState(false);
  const sessionHeld = useSessionHeld();

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      scrollRef.current = node;
      if (typeof forwardedRef === "function") forwardedRef(node);
      else if (forwardedRef) (forwardedRef as { current: HTMLDivElement | null }).current = node;
    },
    [forwardedRef],
  );

  // Follow the conversation only while the reader is already at the bottom.
  // Their own message always scrolls into view; a reply that arrives while they
  // are reading older text gets a jump button instead of yanking them down.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const grew = messages.length > seenCount.current;
    seenCount.current = messages.length;
    if (!grew && !isLoading) return;
    const last = messages[messages.length - 1];
    if (last?.sender === "user" || nearBottom.current) {
      scrollToBottom(el, true);
      nearBottom.current = true;
      setShowJump(false);
    } else if (grew && last?.sender === "model") {
      setShowJump(true);
    }
  }, [messages, isLoading]);

  // The visible area changes when the keyboard opens or the field grows. Stay
  // pinned to the newest message if that is where the reader was.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (nearBottom.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottom.current = isNearBottom(el);
    if (nearBottom.current) setShowJump(false);
  };

  const jump = () => {
    if (scrollRef.current) scrollToBottom(scrollRef.current, true);
    nearBottom.current = true;
    setShowJump(false);
  };

  const empty = messages.length === 0;

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={setRefs as Ref<HTMLDivElement>}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Conversation"
        tabIndex={0}
        onScroll={onScroll}
        className="h-full overflow-y-auto overscroll-contain px-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-plum-400"
      >
        <div
          className={cn(
            "mx-auto flex min-h-full w-full max-w-[45rem] flex-col gap-6 py-4",
            empty && "justify-center",
          )}
        >
          {empty && (
            <div className="text-center">
              <p className="font-display text-2xl font-semibold text-ink-900">What&rsquo;s on your mind?</p>
              <p className="mx-auto mt-2 max-w-xs text-base text-ink-600">
                {returning
                  ? "Even “I don’t know” is a fine place to start."
                  : "A quiet space to unpack what you’re feeling."}
              </p>
              <p className="mt-1 text-sm text-ink-500">Private and judgment-free</p>
              {!hideStarters && (
              <div className="mx-auto mt-6 grid max-w-md grid-cols-2 gap-2">
                {STARTERS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => onStarter(s.prompt)}
                    className="min-h-12 cursor-pointer rounded-2xl border border-ink-200 bg-card px-3 py-2 text-left text-sm font-medium leading-snug text-ink-800 transition-colors hover:border-plum-300 hover:bg-plum-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 disabled:opacity-50"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              )}
            </div>
          )}

          {messages.map((m, i) => {
            const time = m.timestamp.toLocaleTimeString([], timeFormat);
            if (m.sender === "user") {
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.15 }}
                  className="group flex flex-col items-end"
                >
                  <span className="sr-only">You said:</span>
                  <p
                    className={cn(
                      "max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg px-4 py-2.5 text-base leading-6 text-ink-900 [overflow-wrap:anywhere]",
                      m.status === "failed" ? "border border-coral-300 bg-coral-50" : "bg-plum-100",
                    )}
                  >
                    {m.text}
                  </p>
                  {m.status === "failed" ? (
                    <div className="mt-1 flex max-w-[85%] flex-col items-end gap-1">
                      <p role="alert" className="text-right text-sm text-danger">
                        {m.error}
                      </p>
                      {m.sessionEnded ? (
                        // Sign-in ends the session the normal way (the text is kept as a
                        // draft). Not offered while crisis support is on screen.
                        !sessionHeld && (
                          <button
                            type="button"
                            onClick={endSession}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-plum-700 hover:bg-plum-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
                          >
                            <LogIn className="h-4 w-4" aria-hidden="true" />
                            Sign in
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRetry(m.id)}
                          disabled={isLoading}
                          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-plum-700 hover:bg-plum-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 disabled:opacity-50"
                        >
                          <RotateCw className="h-4 w-4" aria-hidden="true" />
                          Retry
                        </button>
                      )}
                    </div>
                  ) : (
                    <time
                      dateTime={m.timestamp.toISOString()}
                      className="mt-1 hidden text-2xs text-ink-500 opacity-0 transition-opacity group-hover:opacity-100 md:block"
                    >
                      {time}
                    </time>
                  )}
                </motion.div>
              );
            }
            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.15 }}
                className="group flex items-start gap-2.5"
                data-index={i}
              >
                <BotAvatar />
                <div className="min-w-0 flex-1">
                  <span className="sr-only">WriteMindly said:</span>
                  <p className="max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-tl-md border border-ink-200/70 bg-card px-4 py-2.5 text-base leading-7 text-ink-800 [overflow-wrap:anywhere]">
                    {m.text}
                  </p>
                  {m.crisis && <CrisisHelplineCard />}
                  <div className="flex items-center gap-2">
                    <CopyReplyButton text={m.text} />
                    <time
                      dateTime={m.timestamp.toISOString()}
                      className="mt-1 hidden text-2xs text-ink-500 opacity-0 transition-opacity group-hover:opacity-100 md:block"
                    >
                      {time}
                    </time>
                  </div>
                </div>
              </motion.div>
            );
          })}

          {isLoading && (
            <div role="status" className="flex items-start gap-2.5" data-testid="typing">
              <BotAvatar />
              <span className="flex h-11 items-center gap-1.5 rounded-2xl rounded-tl-md border border-ink-200/70 bg-card px-4">
                <span className="sr-only">WriteMindly is writing</span>
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink-400 animate-bounce motion-reduce:animate-none [animation-delay:-0.3s]" />
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink-400 animate-bounce motion-reduce:animate-none [animation-delay:-0.15s]" />
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-ink-400 animate-bounce motion-reduce:animate-none" />
              </span>
            </div>
          )}
        </div>
      </div>

      {showJump && (
        <button
          type="button"
          onClick={jump}
          className="absolute bottom-3 left-1/2 inline-flex min-h-11 -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-ink-200 bg-card px-4 text-sm font-semibold text-ink-800 shadow-md hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
        >
          <ArrowDown className="h-4 w-4" aria-hidden="true" />
          New message
        </button>
      )}
    </div>
  );
});
