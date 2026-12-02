/**
 * Remembers which TalkMindly room is open for the browser session, so leaving
 * for another dashboard tab and coming back returns to the same room. Only the
 * room id is kept (never any note text), in sessionStorage so it does not
 * outlive the session, and it is dropped on sign-out and on "back to rooms".
 */
const ROOM_KEY = "talkmindlyRoom.v1";

export function rememberRoom(id: string): void {
  try {
    sessionStorage.setItem(ROOM_KEY, id);
  } catch {
    // Storage blocked: the room just will not be remembered.
  }
}

export function recallRoom(): string | null {
  try {
    return sessionStorage.getItem(ROOM_KEY);
  } catch {
    return null;
  }
}

export function forgetRoom(): void {
  try {
    sessionStorage.removeItem(ROOM_KEY);
  } catch {
    // Nothing was kept.
  }
}
