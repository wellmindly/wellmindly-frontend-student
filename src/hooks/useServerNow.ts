import { useNow } from "./useNow";
import { useServerOffset } from "../lib/serverClock";

/**
 * Like useNow, but on the server's clock (see lib/serverClock): use it for
 * anything the server enforces, such as session join and cancel windows.
 */
export function useServerNow(intervalMs = 30_000): number {
  return useNow(intervalMs) + useServerOffset();
}
