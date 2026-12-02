/**
 * "Someone replied to your note" - what the browser remembers and how it decides
 * what is still unseen.
 *
 * The server only counts replies after a timestamp (`GET /talk/me/activity?since=`).
 * What the student has already opened is kept here, per user, as two plain
 * timestamps: a baseline (`since`, set the first time this device checks) and one
 * "seen up to" time per note. A note is unseen while its newest reply is later than
 * the time it was last opened. Nothing about who replied is ever stored: the API
 * does not send it.
 */

export interface TalkActivityItem {
  noteId: string;
  roomId: string;
  roomName: string;
  notePreview: string;
  newReplies: number;
  lastReplyAt: string;
}

export interface TalkSeenState {
  /** Replies before this were never news on this device. */
  since: string;
  /** noteId -> ISO time of the newest reply the student has had in front of them. */
  notes: Record<string, string>;
}

const KEY_PREFIX = "wm.talkSeen.";
/** Seen entries older than the newest this many are dropped; the server caps lists at 20 anyway. */
const MAX_SEEN_NOTES = 200;

const keyFor = (userId: string) => `${KEY_PREFIX}${userId}`;

function isIso(v: unknown): v is string {
  return typeof v === "string" && !Number.isNaN(Date.parse(v));
}

/** Storage can throw or come back empty (private windows, blocked site data); the signal just starts fresh. */
export function loadSeen(userId: string, now: Date = new Date()): TalkSeenState {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TalkSeenState> | null;
      if (parsed && isIso(parsed.since)) {
        const notes: Record<string, string> = {};
        if (parsed.notes && typeof parsed.notes === "object") {
          for (const [id, at] of Object.entries(parsed.notes)) if (isIso(at)) notes[id] = at;
        }
        return { since: parsed.since, notes };
      }
    }
  } catch {
    /* fall through to a fresh state */
  }
  const fresh: TalkSeenState = { since: now.toISOString(), notes: {} };
  saveSeen(userId, fresh);
  return fresh;
}

export function saveSeen(userId: string, state: TalkSeenState): void {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify(state));
  } catch {
    /* not persisted; the dot may return next visit, which is harmless */
  }
}

/** Signing out (or a dead session) removes every student's marker on this device, not just the current one. */
export function forgetAllSeen(): void {
  try {
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(KEY_PREFIX)) stale.push(k);
    }
    stale.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage unavailable: nothing was kept */
  }
}

/** Newest-first by the time they were seen, then trimmed. */
export function withNoteSeen(state: TalkSeenState, noteId: string, at: string): TalkSeenState {
  const current = state.notes[noteId];
  const next = current && Date.parse(current) >= Date.parse(at) ? current : at;
  const entries = Object.entries({ ...state.notes, [noteId]: next })
    .sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))
    .slice(0, MAX_SEEN_NOTES);
  return { since: state.since, notes: Object.fromEntries(entries) };
}

/** Drops anything the student has already opened, and anything malformed. */
export function unseenItems(items: TalkActivityItem[], state: TalkSeenState): TalkActivityItem[] {
  return items.filter((i) => {
    const seenAt = state.notes[i.noteId];
    return !seenAt || Date.parse(i.lastReplyAt) > Date.parse(seenAt);
  });
}

/** Accepts only well-formed rows from the API; anything else is ignored rather than rendered. */
export function parseActivity(data: unknown): TalkActivityItem[] {
  const rows = (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(rows)) return [];
  const out: TalkActivityItem[] = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (
      typeof o.noteId === "string" &&
      typeof o.roomId === "string" &&
      typeof o.roomName === "string" &&
      typeof o.notePreview === "string" &&
      isIso(o.lastReplyAt)
    ) {
      out.push({
        noteId: o.noteId,
        roomId: o.roomId,
        roomName: o.roomName,
        notePreview: o.notePreview,
        newReplies: typeof o.newReplies === "number" ? o.newReplies : 1,
        lastReplyAt: o.lastReplyAt,
      });
    }
  }
  return out;
}
