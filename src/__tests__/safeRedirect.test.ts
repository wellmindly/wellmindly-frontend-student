import { describe, it, expect } from "vitest";
import { safeRedirectPath } from "../lib/safeRedirect";

const O = "https://wellmindly.com";

describe("safeRedirectPath", () => {
  it("allows in-app paths and keeps query and hash", () => {
    expect(safeRedirectPath("/dashboard", O)).toBe("/dashboard");
    expect(safeRedirectPath("/dashboard?tab=checkin&showResult=checkin", O)).toBe(
      "/dashboard?tab=checkin&showResult=checkin",
    );
    expect(safeRedirectPath("/book/coach#top", O)).toBe("/book/coach#top");
    expect(safeRedirectPath("/", O)).toBe("/");
  });

  it.each([
    "//evil.com",
    "/..//evil.com",
    "/.//evil.com",
    "///evil.com",
    "/\\evil.com",
    "/\\/evil.com",
    "\\\\evil.com",
    "\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    "/ok\\..\\evil",
    "https://evil.com",
    "http://wellmindly.com/x",
    "javascript:alert(1)",
    "data:text/html,hi",
    "evil.com",
    "dashboard",
    "",
    " /dashboard",
  ])("rejects %j", (v) => {
    expect(safeRedirectPath(v, O)).toBeNull();
  });

  it("rejects null and undefined", () => {
    expect(safeRedirectPath(null, O)).toBeNull();
    expect(safeRedirectPath(undefined, O)).toBeNull();
  });
});
