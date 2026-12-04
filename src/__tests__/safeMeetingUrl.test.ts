import { describe, expect, it } from "vitest";
import { canJoinSession, safeMeetingUrl } from "../components/booking/upcoming";
import type { BookedSession } from "../components/booking/types";

describe("safeMeetingUrl", () => {
  it.each([
    ["https://meet.jit.si/wellmindly-counseling-abc", "https://meet.jit.si/wellmindly-counseling-abc"],
    ["  https://meet.jit.si/room  ", "https://meet.jit.si/room"],
    ["https://meet.jit.si/wellmindly-counseling-abc?jwt=a.b.c", "https://meet.jit.si/wellmindly-counseling-abc?jwt=a.b.c"],
  ])("keeps an https link %j", (raw, want) => {
    expect(safeMeetingUrl(raw)).toBe(want);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "http://meet.jit.si/room",
    "/relative/room",
    "//evil.example/room",
    "not a url",
    "",
    null,
    undefined,
  ])("refuses %j", (raw) => {
    expect(safeMeetingUrl(raw as string | null | undefined)).toBeNull();
  });
});

describe("canJoinSession with an unsafe link", () => {
  const now = Date.parse("2026-06-01T06:00:00.000Z");
  const base = {
    id: "s1",
    status: "CONFIRMED",
    startTime: "2026-06-01T06:00:00.000Z",
    endTime: "2026-06-01T07:00:00.000Z",
  } as unknown as BookedSession;

  it("is joinable with an https link", () => {
    expect(canJoinSession({ ...base, meetingLink: "https://meet.jit.si/room" }, now)).toBe(true);
  });

  it("is not joinable with a javascript: link", () => {
    expect(canJoinSession({ ...base, meetingLink: "javascript:alert(1)" }, now)).toBe(false);
  });
});
