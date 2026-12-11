import { useCallback, useEffect, useRef, useState } from "react";
import api, { apiErrorMessage } from "../../services/api";
import { SLOW_REQUEST_TIMEOUT_MS, TIMEOUT_MESSAGE, isTimeoutError } from "../../services/requestTimeouts";
import { trackEvent } from "../../lib/analytics";
import { SESSION_ENDED_SEND_MESSAGE, isSessionEndedError } from "../../lib/sessionExpiry";
import { AI_CONSENT_KEY, type ChatMessage } from "./types";
import { getLocalTimeZone, checkinTimezoneParams } from "../../lib/timezone";
import { clearChat, loadChat, saveChat } from "./chatStore";

function hasAiConsent(): boolean {
  try {
    return localStorage.getItem(AI_CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

function hasUsedBefore(): boolean {
  try {
    return localStorage.getItem("hasUsedWriteMindly") === "true";
  } catch {
    return false;
  }
}

const newSessionId = () => "wm-" + Math.random().toString(36).substring(2) + "-" + Date.now().toString(36);

/** Why a send failed, in words that say what happens next. */
function failureReason(err: unknown): string {
  // "Couldn't reach the server" is only true when there was no response.
  // A reply like the daily limit (429) carries its own reason - show that.
  const data = (err as { response?: { data?: { unavailable?: unknown } } })?.response?.data;
  // The model could not answer. The server did not count it, so say so.
  if (data?.unavailable === true) {
    return "I can't reply right now. That message wasn't counted. Please try again in a little while.";
  }
  if (isTimeoutError(err)) return `${TIMEOUT_MESSAGE} Nothing was lost, tap retry.`;
  const serverReplied = Boolean((err as { response?: unknown })?.response);
  if (!serverReplied) {
    return "We couldn't reach the server, so that message didn't send. Please try again in a moment.";
  }
  const reason = apiErrorMessage(err, "That message didn't send.").trim().replace(/([^.!?])$/, "$1.");
  return reason;
}

/** All WriteMindly state and API calls. The components only render. */
export function useChatSession() {
  // Restored once, so coming back from another tab picks the conversation up.
  const [restored] = useState(loadChat);
  const [aiConsent, setAiConsent] = useState<boolean>(hasAiConsent);
  const [consentDeclined, setConsentDeclined] = useState(false);
  // A starter tapped before consent: sent automatically once they allow.
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(restored?.messages ?? []);
  const [remainingPercent, setRemainingPercent] = useState(restored?.remainingPercent ?? 100);
  const [isLoading, setIsLoading] = useState(false);
  const [returning] = useState(hasUsedBefore);

  const sessionIdRef = useRef(restored?.sessionId ?? newSessionId());
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const consentRef = useRef(aiConsent);
  consentRef.current = aiConsent;
  const loadingRef = useRef(false);
  const [restore, setRestore] = useState<{ text: string; id: number } | null>(null);
  const idCounter = useRef(0);
  const nextId = () => `m${++idCounter.current}`;

  useEffect(() => {
    saveChat({ sessionId: sessionIdRef.current, messages, remainingPercent });
  }, [messages, remainingPercent]);

  const fetchLimits = useCallback(async (id: string) => {
    try {
      const response = await api.get(`/chat/session/${id}`, { params: checkinTimezoneParams() });
      if (response.data && id === sessionIdRef.current) {
        setRemainingPercent(response.data.remainingPercent);
      }
    } catch (err) {
      console.error("Failed to read WriteMindly session limits:", err);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("hasUsedWriteMindly", "true");
    } catch {
      // Storage blocked: only the greeting wording is affected.
    }
    void fetchLimits(sessionIdRef.current);
  }, [fetchLimits]);

  /** Returns true when the message was accepted (so the composer can clear). */
  const send = useCallback(
    (text: string, retryOf?: string): boolean => {
      const body = text.trim();
      if (!body || loadingRef.current) return false;
      if (!consentRef.current) {
        // Nothing leaves the device until the student says yes.
        setPendingText(body);
        setConsentDeclined(false);
        return false;
      }

      const sid = sessionIdRef.current;
      const userMessage: ChatMessage = {
        id: nextId(),
        sender: "user",
        text: body,
        timestamp: new Date(),
        status: "sent",
      };
      const history = messagesRef.current
        .filter((m) => m.status !== "failed" && m.id !== retryOf)
        .map((m) => ({ sender: m.sender, text: m.text }));

      setMessages((prev) => [...prev.filter((m) => m.id !== retryOf), userMessage]);
      loadingRef.current = true;
      setIsLoading(true);
      trackEvent("writemindly_message_sent");

      api
        .post("/chat/message", { sessionId: sid, message: body, history, timezone: getLocalTimeZone() }, { timeout: SLOW_REQUEST_TIMEOUT_MS })
        .then((response) => {
          // The student started a new chat while this was in flight: drop it.
          if (sid !== sessionIdRef.current || !response.data) return;
          setMessages((prev) => [
            ...prev,
            {
              id: nextId(),
              sender: "model",
              text: response.data.response,
              timestamp: new Date(),
              crisis: response.data.crisis === true,
            },
          ]);
          setRemainingPercent(response.data.remainingPercent);
        })
        .catch((err) => {
          console.error("WriteMindly chat request failed:", err);
          if (sid !== sessionIdRef.current) return;
          // The session ended (401): this send does not sign out (lib/sessionExpiry.ts),
          // so put the text back in the field as well, where it outlives the sign-out,
          // and say so plainly instead of the server's "Token has expired."
          const sessionEnded = isSessionEndedError(err);
          const error = sessionEnded ? SESSION_ENDED_SEND_MESSAGE : failureReason(err);
          if (sessionEnded) {
            setRestore((prev) => ({ text: body, id: (prev?.id ?? 0) + 1 }));
          }
          const left = (err as { response?: { data?: { remainingPercent?: unknown } } })?.response?.data?.remainingPercent;
          if (typeof left === "number") setRemainingPercent(left);
          setMessages((prev) =>
            prev.map((m) => (m.id === userMessage.id ? { ...m, status: "failed", error, sessionEnded } : m)),
          );
        })
        .finally(() => {
          if (sid === sessionIdRef.current) {
            loadingRef.current = false;
            setIsLoading(false);
          }
        });
      return true;
    },
    [],
  );

  const retry = useCallback(
    (id: string) => {
      // A send the session refused would only fail again; the message offers sign-in instead.
      const failed = messagesRef.current.find((m) => m.id === id && m.status === "failed" && !m.sessionEnded);
      if (failed) send(failed.text, id);
    },
    [send],
  );

  const allowAi = useCallback(() => {
    try {
      localStorage.setItem(AI_CONSENT_KEY, "granted");
    } catch {
      // Storage blocked: consent still holds for this visit.
    }
    consentRef.current = true;
    setAiConsent(true);
    setConsentDeclined(false);
    trackEvent("writemindly_ai_consent_granted");
  }, []);

  const declineAi = useCallback(() => {
    setPendingText(null);
    setConsentDeclined(true);
  }, []);

  // Send the starter they tapped before allowing, now that they have.
  useEffect(() => {
    if (aiConsent && pendingText) {
      const text = pendingText;
      setPendingText(null);
      send(text);
    }
  }, [aiConsent, pendingText, send]);

  /**
   * Clear the screen and start fresh. Nothing here is worth waiting on:
   * DELETE /chat/session/:id is a no-op on the server (chat is stateless) and
   * the transcript only ever lived in this component's state, so ending a
   * session can never hang.
   */
  const startNewChat = useCallback(() => {
    const ended = sessionIdRef.current;
    const fresh = newSessionId();
    sessionIdRef.current = fresh;
    loadingRef.current = false;
    setIsLoading(false);
    setMessages([]);
    clearChat();
    api.delete(`/chat/session/${ended}`).catch((err) => console.error("Failed to delete session on backend:", err));
    void fetchLimits(fresh);
  }, [fetchLimits]);

  return {
    aiConsent,
    consentDeclined,
    setConsentDeclined,
    hasPending: pendingText !== null,
    messages,
    remainingPercent,
    isLoading,
    returning,
    send,
    retry,
    restore,
    allowAi,
    declineAi,
    startNewChat,
  };
}
