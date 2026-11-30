/**
 * Validate a post-login redirect that arrived in a query param.
 *
 * Only an in-app path is allowed: it must start with a single "/" (not "//" or
 * "/\"), contain no backslash or control character (browsers strip tabs and
 * newlines and treat "\" as "/", so "/\evil.com" and "/<tab>/evil.com" both
 * leave the site), and resolve to our own origin. Returns the normalised
 * path + search + hash, or null when the value is not allowed.
 */
export function safeRedirectPath(
  raw: string | null | undefined,
  origin: string = typeof window !== "undefined" ? window.location.origin : "http://localhost",
): string | null {
  if (typeof raw !== "string" || raw === "") return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return null;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return null;
    const out = url.pathname + url.search + url.hash;
    // "/..//evil.com" normalises to "//evil.com": never hand back a
    // protocol-relative path, even though the router treats it as in-app today.
    if (out.startsWith("//")) return null;
    return out;
  } catch {
    return null;
  }
}
