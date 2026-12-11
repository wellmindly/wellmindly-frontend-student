/**
 * Web Storage that never throws. Reading `window.localStorage` (or calling
 * getItem/setItem) throws when storage is blocked: Safari private mode, blocked
 * site data, some in-app browsers and embedded webviews. An uncaught throw on
 * the auth or boot path takes down every route, /crisis included, so all of it
 * goes through here: a read that fails is "nothing stored" (signed out), a
 * write that fails is skipped.
 */
type Area = "localStorage" | "sessionStorage";

function area(name: Area): Storage | null {
  try {
    return typeof window === "undefined" ? null : window[name];
  } catch {
    return null;
  }
}

function make(name: Area) {
  return {
    get(key: string): string | null {
      try {
        return area(name)?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    set(key: string, value: string): void {
      try {
        area(name)?.setItem(key, value);
      } catch {
        // Blocked or full: not kept.
      }
    },
    remove(key: string): void {
      try {
        area(name)?.removeItem(key);
      } catch {
        // Blocked: nothing was kept.
      }
    },
  };
}

export const safeLocal = make("localStorage");
export const safeSession = make("sessionStorage");
