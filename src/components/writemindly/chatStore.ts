import type { ChatMessage } from "./types";

/**
 * Keeps the open WriteMindly conversation for the length of the browser
 * session, so moving to another dashboard tab and back does not wipe it.
 *
 * sessionStorage, never localStorage: these are private reflections and must
 * not outlive the session on a shared device. It is cleared on sign-out, on
 * "Start new chat", and ignored if a different student is signed in.
 */
const CHAT_KEY = "writemindlyChat.v1";

export interface StoredChat {
  sessionId: string;
  messages: ChatMessage[];
  remainingPercent: number;
}

interface Persisted {
  userId: string | null;
  sessionId: string;
  remainingPercent: number;
  messages: (Omit<ChatMessage, "timestamp"> & { timestamp: string })[];
}

/** Id of the signed-in student, read the same way the API client reads the token. */
function currentUserId(): string | null {
  try {
    const raw = localStorage.getItem("user");
    const id = raw ? (JSON.parse(raw) as { id?: unknown }).id : null;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}

export function clearChat(): void {
  try {
    sessionStorage.removeItem(CHAT_KEY);
  } catch {
    // Storage blocked: nothing was kept.
  }
}

export function saveChat(chat: StoredChat): void {
  try {
    if (chat.messages.length === 0) {
      sessionStorage.removeItem(CHAT_KEY);
      return;
    }
    const data: Persisted = {
      userId: currentUserId(),
      sessionId: chat.sessionId,
      remainingPercent: chat.remainingPercent,
      messages: chat.messages.map((m) => ({ ...m, timestamp: m.timestamp.toISOString() })),
    };
    sessionStorage.setItem(CHAT_KEY, JSON.stringify(data));
  } catch {
    // Storage blocked or full: the chat still works, it just will not survive a tab switch.
  }
}

export function loadChat(): StoredChat | null {
  try {
    const raw = sessionStorage.getItem(CHAT_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Persisted;
    if (data.userId !== currentUserId() || typeof data.sessionId !== "string" || !Array.isArray(data.messages)) {
      clearChat();
      return null;
    }
    const messages: ChatMessage[] = data.messages.map((m) => ({ ...m, timestamp: new Date(m.timestamp) }));
    // A reply that was still in flight when the tab changed never arrived here.
    const last = messages[messages.length - 1];
    if (last && last.sender === "user" && last.status !== "failed") {
      messages[messages.length - 1] = {
        ...last,
        status: "failed",
        error: "We didn't get a reply to that message. You can send it again.",
      };
    }
    return {
      sessionId: data.sessionId,
      messages,
      remainingPercent: typeof data.remainingPercent === "number" ? data.remainingPercent : 100,
    };
  } catch {
    clearChat();
    return null;
  }
}
