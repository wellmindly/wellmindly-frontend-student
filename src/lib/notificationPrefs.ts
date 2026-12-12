/** Notification settings shapes and copy (backend src/routes/notifications.ts). */

export interface NotificationPreferences {
  sessionReminders: boolean;
  talkReplies: boolean;
  dailyCheckIn: boolean;
  quizNudges: boolean;
  dailyReminderTime: string;
  timezone: string | null;
  quietHoursStart: string;
  quietHoursEnd: string;
}

export type SwitchKey = "sessionReminders" | "talkReplies" | "quizNudges";
export type QuietKey = "quietHoursStart" | "quietHoursEnd";
export type SavableKey = SwitchKey | QuietKey | "timezone";

export const SWITCHES: { key: SwitchKey; label: string; hint: string }[] = [
  {
    key: "sessionReminders",
    label: "Session reminders",
    hint: "Bookings and changes, reminders before a session with your counselor, and a short feedback ask after.",
  },
  {
    key: "talkReplies",
    label: "TalkMindly replies",
    hint: "When someone replies to your post.",
  },
  {
    key: "quizNudges",
    label: "Wellbeing check-in reminder",
    hint: "A reminder two weeks after your Wellbeing check-in, so you can see how things compare.",
  },
];

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Problem with a quiet-hours pair, or null when the server would accept it. */
export function quietHoursError(start: string, end: string): string | null {
  if (!HHMM.test(start) || !HHMM.test(end)) return "Pick a full time, like 22:00.";
  if (start === end) return "Start and end need to be different times.";
  return null;
}
