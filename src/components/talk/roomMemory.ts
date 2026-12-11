/**
 * Remembers which TalkMindly room is open for the browser session, so leaving
 * for another dashboard tab and coming back returns to the same room. Only the
 * room id is kept (never any note text), in sessionStorage so it does not
 * outlive the session, and it is dropped on sign-out and on "back to rooms".
 */
const ROOM_KEY = "talkmindlyRoom.v1";
/** The room's display name, so Home can say "See what others said in Exam stress". */
const ROOM_NAME_KEY = "talkmindlyRoomName.v1";
/** A note to open once the remembered room has loaded (Home's "Someone replied" row). */
const PENDING_NOTE_KEY = "talkmindlyPendingNote.v1";
/** The last room opened this session. It outlives "back to rooms" so the list can offer "Continue". */
const LAST_ROOM_KEY = "talkmindlyLastRoom.v1";

export function rememberRoom(id: string, name?: string): void {
  try {
    sessionStorage.setItem(ROOM_KEY, id);
    sessionStorage.setItem(LAST_ROOM_KEY, id);
    if (name) sessionStorage.setItem(ROOM_NAME_KEY, name);
    else sessionStorage.removeItem(ROOM_NAME_KEY);
  } catch {
    // Storage blocked: the room just will not be remembered.
  }
}

export function recallRoomName(): string | null {
  try {
    return sessionStorage.getItem(ROOM_KEY) ? sessionStorage.getItem(ROOM_NAME_KEY) : null;
  } catch {
    return null;
  }
}

export function rememberPendingNote(noteId: string): void {
  try {
    sessionStorage.setItem(PENDING_NOTE_KEY, noteId);
  } catch {
    // The room still opens; the student taps the note themselves.
  }
}

/** Reads and clears the pending note, so it opens once. */
export function takePendingNote(): string | null {
  try {
    const id = sessionStorage.getItem(PENDING_NOTE_KEY);
    sessionStorage.removeItem(PENDING_NOTE_KEY);
    return id;
  } catch {
    return null;
  }
}

export function recallRoom(): string | null {
  try {
    return sessionStorage.getItem(ROOM_KEY);
  } catch {
    return null;
  }
}

/** The room the student was last in this session, even after going back to the list. */
export function recallLastRoom(): string | null {
  try {
    return sessionStorage.getItem(LAST_ROOM_KEY);
  } catch {
    return null;
  }
}

/** "Back to rooms": the open room is closed, but the list may still offer it as "Continue". */
export function leaveRoom(): void {
  try {
    sessionStorage.removeItem(ROOM_KEY);
    sessionStorage.removeItem(ROOM_NAME_KEY);
    sessionStorage.removeItem(PENDING_NOTE_KEY);
  } catch {
    // Nothing was kept.
  }
}

/** Sign-out, or the room no longer exists: forget everything, "Continue" included. */
export function forgetRoom(): void {
  leaveRoom();
  try {
    sessionStorage.removeItem(LAST_ROOM_KEY);
  } catch {
    // Nothing was kept.
  }
}
