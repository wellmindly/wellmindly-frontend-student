import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Send,
  Mic,
  MicOff,
  Trash2,
  ShieldCheck,
  Sparkles
} from "lucide-react";
import api, { apiErrorMessage } from "../../services/api";
import { Button, ConfirmSheet, IconButton, Input, Sheet } from "../ui";
import { cn } from "../../lib/cn";
import { scrollToElement } from "../../lib/a11y";
import { trackEvent } from "../../lib/analytics";

interface Message {
  sender: "user" | "model";
  text: string;
  timestamp: Date;
  /** Set when the backend matched crisis phrasing in the student's message. */
  crisis?: boolean;
}

const WELLNESS_STARTERS = [
  {
    emoji: "🌿",
    label: "Overwhelmed with coursework",
    prompt: "I have so many assignments and deadlines piling up and I'm feeling paralyzed. Can you help me break this down into small, manageable steps?",
  },
  {
    emoji: "💭",
    label: "Can't stop overthinking",
    prompt: "My mind won't stop spiraling over something that happened today. How can I slow down and get perspective?",
  },
  {
    emoji: "🌙",
    label: "Trouble sleeping & racing thoughts",
    prompt: "It's late and my mind won't quiet down for sleep. Can you guide me through unwinding?",
  },
  {
    emoji: "💬",
    label: "Just need to vent",
    prompt: "I just need a safe, judgment-free space to let out what's frustrating me today.",
  },
  {
    emoji: "🫁",
    label: "2-min breathing exercise",
    prompt: "I'm feeling anxious and tense. Can you walk me through a calming breathing exercise right now?",
  },
  {
    emoji: "✨",
    label: "Feeling lonely or disconnected",
    prompt: "Lately I've been feeling isolated and disconnected on campus. How can I be kinder to myself right now?",
  },
];

/**
 * Daily-quota ring. Rendered small in the header (a glanceable, tappable status
 * control) and larger inside the Session & privacy sheet. One component so the
 * two never drift. Colour steps from calm plum → gold → coral as the allowance
 * runs low.
 */
function QuotaRing({ percent, className }: { percent: number; className?: string }) {
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;
  return (
    <div className={cn("relative flex items-center justify-center shrink-0", className)}>
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="18" cy="18" r={radius} className="stroke-ink-100" strokeWidth="3.5" fill="transparent" />
        <circle
          cx="18"
          cy="18"
          r={radius}
          className={`transition-all duration-500 ${
            percent > 50 ? "stroke-plum-500" : percent > 20 ? "stroke-gold-500" : "stroke-coral-500"
          }`}
          strokeWidth="3.5"
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </svg>
      <span aria-hidden="true" className="absolute text-2xs font-black text-ink-700">
        {percent}%
      </span>
    </div>
  );
}

/**
 * Shown under a reply when the backend flags crisis phrasing. Static (no
 * animation), so it is reduced-motion safe, and it sits below the bot's reply
 * rather than replacing it.
 */
export function CrisisHelplineCard() {
  return (
    <section
      role="region"
      aria-label="Helpline support"
      className="mt-3 rounded-xl border border-plum-200 bg-plum-50 p-3.5 text-ink-800"
    >
      <p className="text-sm font-semibold text-ink-900">You don't have to go through this alone.</p>
      <Link
        to="/crisis"
        className="mt-2.5 inline-flex min-h-11 items-center justify-center rounded-xl bg-plum-600 px-4 text-sm font-semibold text-plum-50 transition-colors hover:bg-plum-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600"
      >
        See helplines near you
      </Link>
      <p className="mt-2.5 text-xs leading-relaxed text-ink-700">
        If you are in immediate danger, call your local emergency number.
      </p>
    </section>
  );
}

// App Store Guideline 5.1.2(i): name the third-party AI that receives the
// student's words and get explicit permission before the first message.
// Bump the version if the provider or what is sent ever changes.
const AI_CONSENT_KEY = "writemindlyAiConsent.v1";

function hasAiConsent(): boolean {
  try {
    return localStorage.getItem(AI_CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

export function WriteMindlyTab() {
  const [aiConsent, setAiConsent] = useState<boolean>(hasAiConsent);
  const [consentDeclined, setConsentDeclined] = useState(false);
  // A starter tapped before consent: sent automatically once they allow.
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState<string>("");
  const [inputValue, setInputValue] = useState("");
  const [remainingPercent, setRemainingPercent] = useState<number>(100);
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeechSupported, setIsSpeechSupported] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const silenceTimerRef = useRef<any>(null);

  const fetchSessionLimits = async (id: string) => {
    try {
      const response = await api.get(`/chat/session/${id}`);
      if (response.data) {
        setRemainingPercent(response.data.remainingPercent);
      }
    } catch (err) {
      console.error("Failed to read WriteMindly session limits:", err);
    }
  };

  // Initialize Speech Recognition support check
  useEffect(() => {
    const SpeechRecognitionClass =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognitionClass) {
      setIsSpeechSupported(true);
      const rec = new SpeechRecognitionClass();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";

      rec.onstart = () => {
        setIsRecording(true);
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }
        // Auto-stop if they don't say anything for 5 seconds initially
        silenceTimerRef.current = setTimeout(() => {
          rec.stop();
        }, 5000);
      };

      rec.onresult = (event: any) => {
        // Clear silence timer immediately whenever speech/results are detected
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }

        let finalTranscript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript + " ";
          }
        }

        if (finalTranscript) {
          setInputValue((prev) => {
            const trimmedPrev = prev.trim();
            const trimmedNew = finalTranscript.trim();
            return trimmedPrev ? trimmedPrev + " " + trimmedNew : trimmedNew;
          });
        }

        // Wait 3 seconds of complete silence before stopping the microphone
        silenceTimerRef.current = setTimeout(() => {
          rec.stop();
        }, 3000);
      };

      rec.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        setIsRecording(false);
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }
      };

      rec.onend = () => {
        setIsRecording(false);
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
        }
      };

      recognitionRef.current = rec;
    }
  }, []);

  // Initialize Session on mount
  useEffect(() => {
    // Generate UUID for the temporary session
    const tempSessionId = "wm-" + Math.random().toString(36).substring(2) + "-" + Date.now().toString(36);
    setSessionId(tempSessionId);

    // Copywriting configuration check
    const hasUsed = localStorage.getItem("hasUsedWriteMindly") === "true";
    const initialText = hasUsed
      ? "Welcome back to WriteMindly. I'm your confidential support companion. How are you feeling right now? Even 'I don't know' is a fine place to start."
      : "Hi, I'm WriteMindly, your personal support companion. This is a quiet, judgment-free space to decompress, unpack stress, or explore what you're feeling right now.";

    setMessages([
      {
        sender: "model",
        text: initialText,
        timestamp: new Date()
      }
    ]);

    localStorage.setItem("hasUsedWriteMindly", "true");

    fetchSessionLimits(tempSessionId);

    return () => {
      // Clean up recording if running
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
    };
  }, []);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    scrollToElement(chatEndRef.current);
  }, [messages, isLoading]);

  // Submit Message function (invoked by form or quick support tools)
  const submitMessage = async (textToSend: string) => {
    const userMessageText = textToSend.trim();
    if (!userMessageText || isLoading) return;
    if (!aiConsent) {
      // Nothing leaves the device until the student says yes.
      setPendingText(userMessageText);
      setConsentDeclined(false);
      return;
    }

    setInputValue("");
    setError(null);

    const newMessages: Message[] = [
      ...messages,
      { sender: "user", text: userMessageText, timestamp: new Date() }
    ];
    setMessages(newMessages);
    setIsLoading(true);
    trackEvent("writemindly_message_sent");

    try {
      // Map state messages to request format (ignoring initial prompt)
      const chatHistory = messages.slice(1).map((m) => ({
        sender: m.sender,
        text: m.text
      }));

      const response = await api.post("/chat/message", {
        sessionId,
        message: userMessageText,
        history: chatHistory
      });

      if (response.data) {
        setMessages((prev) => [
          ...prev,
          {
            sender: "model",
            text: response.data.response,
            timestamp: new Date(),
            crisis: response.data.crisis === true
          }
        ]);
        setRemainingPercent(response.data.remainingPercent);
      }
    } catch (err) {
      console.error("WriteMindly chat request failed:", err);
      setMessages((prev) => prev.slice(0, -1));
      setInputValue(userMessageText);
      // "Couldn't reach the server" is only true when there was no response.
      // A reply like the daily limit (429) carries its own reason - show that.
      const serverReplied = Boolean((err as { response?: unknown })?.response);
      const reason = apiErrorMessage(err, "That message didn't send.").trim().replace(/([^.!?])$/, "$1.");
      setError(
        serverReplied
          ? `${reason} Your words are still in the box.`
          : "We couldn't reach the server, so that message didn't send. Your words are still in the box. Please try again in a moment.",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const allowAi = () => {
    try {
      localStorage.setItem(AI_CONSENT_KEY, "granted");
    } catch {
      // Storage blocked: consent still holds for this visit.
    }
    setAiConsent(true);
    setConsentDeclined(false);
    trackEvent("writemindly_ai_consent_granted");
  };

  // Send the starter they tapped before allowing, now that they have.
  useEffect(() => {
    if (aiConsent && pendingText) {
      const text = pendingText;
      setPendingText(null);
      void submitMessage(text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiConsent]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await submitMessage(inputValue);
  };

  // Toggle Microphone Speech-to-Text
  const handleToggleRecord = () => {
    if (!recognitionRef.current) return;

    if (isRecording) {
      recognitionRef.current.stop();
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
    } else {
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.error("Speech Recognition failed to start:", e);
      }
    }
  };

  // End and Reset Session
  const endSession = () => {
    // ConfirmSheet leaves closing to the caller so a slow confirm can show a
    // spinner. This one never closed at all, so after "End session" the
    // conversation reset behind a dialog that stayed put, and the only way back
    // to the fresh page was the Cancel button.
    //
    // Nothing here is worth waiting on: DELETE /chat/session/:id is a no-op on
    // the server (chat is stateless - see backend/src/routes/chat.ts) and the
    // transcript only ever lived in this component's state. So clear the screen
    // and close immediately, then let the request and the quota refresh land on
    // their own. Ending a session must never be a thing that can hang.
    const endedSessionId = sessionId;
    const newTempSessionId = "wm-" + Math.random().toString(36).substring(2) + "-" + Date.now().toString(36);

    setConfirmOpen(false);
    setSessionId(newTempSessionId);
    setInputValue("");
    setError(null);
    setMessages([
      {
        sender: "model",
        text: "Fresh session started. I'm WriteMindly, your support companion. What's on your mind right now?",
        timestamp: new Date()
      }
    ]);

    api
      .delete(`/chat/session/${endedSessionId}`)
      .catch((err) => console.error("Failed to delete session on backend:", err));
    fetchSessionLimits(newTempSessionId);
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-12rem)] min-h-[500px] bg-card rounded-3xl border border-ink-100 shadow-sm overflow-hidden">
      {/* 1. Header Area */}
      <header className="px-4 py-3 sm:px-6 sm:py-3.5 border-b border-ink-100 flex items-center justify-between gap-2 shrink-0 bg-paper-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative">
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-gradient-to-tr from-plum-600 to-teal-500 text-plum-50 flex items-center justify-center shadow-md shrink-0">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            {/* Active Pulse Status Indicator */}
            <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5" title="Bot is active and listening">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-teal-500 border-2 border-card" />
            </span>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-ink-900 font-display leading-none">
                WriteMindly
              </h2>
              {/* Badge from sm up: at 375px it wrapped onto three lines and
                  pushed the header to twice its height. */}
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md text-2xs font-extrabold bg-plum-50 text-plum-700 border border-plum-200/60 whitespace-nowrap">
                Support Chat Companion
              </span>
            </div>
            <p className="text-2xs text-ink-500 font-medium mt-1 flex items-center gap-1.5 min-w-0">
              <span className="w-1.5 h-1.5 shrink-0 rounded-full bg-teal-500" />
              <span className="truncate">Private and judgment-free</span>
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Session status - a glanceable quota ring that opens the full
              quota + privacy detail sheet. On the phone it's just the ring
              (32px); the two label lines appear from sm up. */}
          <button
            type="button"
            onClick={() => setSessionOpen(true)}
            aria-haspopup="dialog"
            className="flex items-center gap-2 min-h-11 bg-card px-2 py-1 sm:px-3 sm:py-1.5 rounded-2xl border border-ink-100 shadow-sm hover:border-ink-200 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
          >
            <span className="sr-only">{remainingPercent}% of today's messages left, resets tomorrow. View session and privacy details.</span>
            <QuotaRing percent={remainingPercent} className="h-8 w-8 sm:h-9 sm:w-9" />
            <div className="hidden sm:block text-left text-2xs leading-tight">
              <p className="font-extrabold text-ink-900 uppercase">Messages left</p>
              <p className="font-semibold text-ink-400">Resets tomorrow</p>
            </div>
          </button>

          {/* End Session Button */}
          <Button
            variant="ghost"
            size="sm"
            leadingIcon={<Trash2 />}
            onClick={() => setConfirmOpen(true)}
            aria-label="End session"
            className="text-coral-600 hover:bg-coral-50"
          >
            <span className="hidden sm:inline">End session</span>
          </Button>
        </div>
      </header>

      {/* 2. Chat History Viewport */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6 space-y-4 bg-gradient-to-b from-paper-2/40 to-card relative">
        {/* Message Log */}
        <div
          role="log"
          aria-live="polite"
          aria-label="Conversation"
          className="max-w-3xl mx-auto flex flex-col gap-4 text-sm"
        >
          <AnimatePresence initial={false}>
            {messages.map((msg, index) => {
              const isUser = msg.sender === "user";
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  {isUser ? (
                    <div className="bg-plum-500 text-plum-50 rounded-2xl rounded-tr-sm px-4 py-3 max-w-[85%] sm:max-w-[70%] font-medium leading-relaxed shadow-sm">
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      <span className="block text-2xs mt-1.5 text-right font-semibold select-none text-plum-100">
                        {msg.timestamp.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit"
                        })}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 max-w-[92%] sm:max-w-[78%]">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-plum-600 to-teal-500 text-plum-50 flex items-center justify-center shrink-0 mt-0.5 shadow-sm select-none">
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="bg-card text-ink-800 rounded-2xl rounded-tl-sm border border-ink-200/80 p-3.5 sm:p-4 shadow-sm">
                        <p className="whitespace-pre-wrap leading-relaxed text-sm text-ink-800 font-normal">{msg.text}</p>
                        {msg.crisis && <CrisisHelplineCard />}
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Starters while the chat is fresh: a few tappable chips, no boxed
              card or instructions. Typing is always the main path. */}
          {messages.length <= 1 && (
            <div className="mt-1 flex flex-wrap gap-2">
              {WELLNESS_STARTERS.slice(0, 4).map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => submitMessage(s.prompt)}
                  disabled={isLoading}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink-200 bg-card px-3.5 text-xs font-medium text-ink-700 transition-colors hover:border-plum-400 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 disabled:opacity-50"
                >
                  <span aria-hidden="true">{s.emoji}</span>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {/* AI Generation Loading Indicator */}
          {isLoading && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex justify-start"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-plum-600 to-teal-500 text-plum-50 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <Sparkles className="w-4 h-4 text-plum-50" aria-hidden="true" />
                </div>
                <div className="bg-card border border-ink-200/80 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2.5 shadow-sm">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-plum-500 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-2 h-2 rounded-full bg-plum-500 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-2 h-2 rounded-full bg-plum-500 animate-bounce" />
                  </div>
                  <span className="text-2xs font-bold text-ink-500 select-none">
                    WriteMindly is reflecting...
                  </span>
                </div>
              </div>
            </motion.div>
          )}

          <div ref={chatEndRef} />
        </div>
      </div>

      {/* 3. Session Limit Warnings */}
      {remainingPercent <= 0 && (
        <div className="bg-gold-50 border-y border-gold-200/50 px-6 py-2 flex items-center justify-center gap-2 select-none shrink-0">
          <span className="text-xs font-extrabold text-gold-800">
            You've used all of today's messages. Anything you write now gets a short standard reply, and your full allowance is back tomorrow.
          </span>
        </div>
      )}

      {/* 4. Chat Typing Input Bar */}
      <footer
        className={cn(
          "px-4 py-3 sm:px-6 sm:py-3.5 border-t border-ink-100 bg-paper-2",
          // The consent card is taller than a phone's leftover space inside this
          // fixed-height panel. Let it scroll (and shrink the transcript) so the
          // buttons are always reachable; the composer itself stays fixed.
          aiConsent ? "shrink-0" : "min-h-0 max-h-[75%] overflow-y-auto overscroll-contain"
        )}
      >
        <p role="status" aria-live="polite" className="min-h-5 text-center text-xs font-medium text-danger mb-2">
          {error}
        </p>

        {!aiConsent ? (
          <div className="max-w-3xl mx-auto rounded-2xl border border-ink-200/70 bg-card p-4 sm:p-5 shadow-sm">
            <p className="mb-3 text-sm text-ink-700">
              If you are in crisis or in danger right now, you don&rsquo;t need to allow anything first.{" "}
              <Link to="/crisis" className="font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600">
                See helplines near you
              </Link>
              .
            </p>
            {consentDeclined ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-ink-600">
                  No problem. WriteMindly stays off until you allow it. Check-ins, TalkMindly and helplines work without it.
                </p>
                <Button variant="secondary" size="sm" onClick={() => setConsentDeclined(false)}>
                  Review
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-sage-600" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-bold text-ink-900">Before you start</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-600">
                      WriteMindly replies using <strong className="font-semibold text-ink-800">Google Gemini</strong>, an AI service from Google.
                      To get a reply, the message you type and the earlier messages in this chat are sent to Google, which uses them to write the answer. We don&rsquo;t send your name, email or account details, and we don&rsquo;t save your words.
                    </p>
                    {pendingText && (
                      <p className="mt-2 text-xs text-ink-500">Allow it and we&rsquo;ll send the message you picked.</p>
                    )}
                  </div>
                </div>
                <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setPendingText(null);
                      setConsentDeclined(true);
                    }}
                  >
                    Not now
                  </Button>
                  <Button variant="primary" size="md" onClick={allowAi}>
                    Allow and continue
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
        <>
        {/* Coping shortcuts: only mid-conversation; the fresh chat already shows starters. */}
        {messages.length > 1 && (
        <div className="max-w-3xl mx-auto mb-2.5 flex items-center gap-2 overflow-x-auto pb-1 text-2xs">
          <button
            type="button"
            onClick={() => submitMessage("Can you guide me through a 2-minute calming breathing exercise to ease my anxiety?")}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-ink-200/80 bg-card hover:border-teal-400 hover:bg-teal-50 text-ink-700 font-semibold shrink-0 cursor-pointer transition-colors disabled:opacity-50"
          >
            <span aria-hidden="true">🫁</span> 2-min breath
          </button>
          <button
            type="button"
            onClick={() => submitMessage("Can you walk me through the 5-4-3-2-1 grounding technique to help me feel steady right now?")}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-ink-200/80 bg-card hover:border-sage-400 hover:bg-sage-50 text-ink-700 font-semibold shrink-0 cursor-pointer transition-colors disabled:opacity-50"
          >
            <span aria-hidden="true">🌿</span> 5-4-3-2-1 grounding
          </button>
          <button
            type="button"
            onClick={() => submitMessage("I have a stressful, persistent thought I can't shake. Can you help me gently reframe it?")}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-ink-200/80 bg-card hover:border-gold-400 hover:bg-gold-50 text-ink-700 font-semibold shrink-0 cursor-pointer transition-colors disabled:opacity-50"
          >
            <span aria-hidden="true">💡</span> Reframe thought
          </button>
          <button
            type="button"
            onClick={() => submitMessage("Can you give me a gentle reflection prompt for where I'm at today?")}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-ink-200/80 bg-card hover:border-plum-400 hover:bg-plum-50 text-ink-700 font-semibold shrink-0 cursor-pointer transition-colors disabled:opacity-50"
          >
            <span aria-hidden="true">✍️</span> Reflection prompt
          </button>
        </div>
        )}

        <form onSubmit={handleSendMessage} className="max-w-3xl mx-auto flex gap-3 relative items-center">
          <div className="flex-1">
            <Input
              label="Your message"
              hideLabel
              className="text-base"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              disabled={isLoading}
              placeholder={
                isRecording
                  ? "Listening... Speak your mind clearly."
                  : "What's on your mind?"
              }
              trailing={
                isSpeechSupported ? (
                  <IconButton
                    size="sm"
                    label={isRecording ? "Stop voice input" : "Start voice input"}
                    aria-pressed={isRecording}
                    disabled={isLoading}
                    onClick={handleToggleRecord}
                    variant={isRecording ? "danger" : "ghost"}
                    icon={isRecording ? <MicOff /> : <Mic />}
                  />
                ) : undefined
              }
            />
          </div>

          {/* Send Message Button */}
          <IconButton
            label="Send message"
            variant="primary"
            size="md"
            type="submit"
            disabled={isLoading || !inputValue.trim()}
            icon={<Send />}
          />
        </form>
        </>
        )}
      </footer>

      <ConfirmSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={endSession}
        title="End this session?"
        description="This clears the conversation from your screen and starts a fresh one. It does not delete the daily message count described at the top of this page, and it does not give you more messages for today."
        confirmLabel="End session"
        destructive
      />

      {/* Session & privacy detail - opened from the header status control or the
          "How it works" link. Holds the quota readout and the full privacy note
          so neither has to sit on the main screen. */}
      <Sheet
        open={sessionOpen}
        onClose={() => setSessionOpen(false)}
        title="Session & privacy"
        size="sm"
      >
        <div className="space-y-5 pb-2 text-left">
          <div className="flex items-center gap-3 rounded-2xl border border-ink-100 bg-paper-2 p-4">
            <QuotaRing percent={remainingPercent} className="h-12 w-12" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink-900">{remainingPercent}% of today&rsquo;s messages left</p>
              <p className="text-xs font-medium text-ink-500">Your full allowance returns tomorrow.</p>
            </div>
          </div>
          <div className="flex gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" aria-hidden="true" />
            <p className="text-xs font-medium leading-relaxed text-ink-600">
              What you type is sent to our AI provider, Google Gemini, so it can reply, and we do not save the words themselves (neither in logs nor in the database). We do save one row per message, with the date, the time and your account, so we can apply a daily limit. Staff can see that record and it never contains anything you wrote. Ending the session clears this screen; it does not delete those rows.
            </p>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
