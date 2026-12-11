/**
 * The server's cap on one chat message. Nothing is cut off on the way in: past
 * this the counter turns red and the server decides (a crisis message of any
 * length still gets the crisis reply; anything else gets a "too long" answer).
 */
export const CHAT_MAX_CHARS = 4000;

export interface ChatMessage {
  id: string;
  sender: "user" | "model";
  text: string;
  timestamp: Date;
  /** Set when the backend matched crisis phrasing in the student's message. */
  crisis?: boolean;
  /** User messages only. "failed" shows a Retry button. */
  status?: "sent" | "failed";
  /** Why a failed message did not send. */
  error?: string;
  /** Failed because the session ended (401): offer sign-in, not a retry that cannot work. */
  sessionEnded?: boolean;
}

export const STARTERS = [
  {
    label: "Overwhelmed with coursework",
    prompt: "I have so many assignments and deadlines piling up and I'm feeling paralyzed. Can you help me break this down into small, manageable steps?",
  },
  {
    label: "Can't stop overthinking",
    prompt: "My mind won't stop spiraling over something that happened today. How can I slow down and get perspective?",
  },
  {
    label: "Trouble sleeping",
    prompt: "It's late and my mind won't quiet down for sleep. Can you guide me through unwinding?",
  },
  {
    label: "Just need to vent",
    prompt: "I just need a safe, judgment-free space to let out what's frustrating me today.",
  },
] as const;

// App Store Guideline 5.1.2(i): name the third-party AI that receives the
// student's words and get explicit permission before the first message.
// Bump the version if the provider or what is sent ever changes.
export const AI_CONSENT_KEY = "writemindlyAiConsent.v1";
