import { afterEach, describe, expect, it, vi } from "vitest";
import { checkinBody, checkinTimezoneParams, getLocalTimeZone } from "./timezone";

function stubZone(timeZone: unknown) {
  vi.spyOn(Intl, "DateTimeFormat").mockImplementation(
    () => ({ resolvedOptions: () => ({ timeZone }) }) as unknown as Intl.DateTimeFormat,
  );
}

afterEach(() => vi.restoreAllMocks());

describe("check-in time zone", () => {
  it("sends the resolved IANA zone on both calls", () => {
    stubZone("Asia/Kolkata");
    expect(getLocalTimeZone()).toBe("Asia/Kolkata");
    expect(checkinTimezoneParams()).toEqual({ timezone: "Asia/Kolkata" });
    expect(checkinBody(4)).toEqual({ rating: 4, timezone: "Asia/Kolkata" });
  });

  it("leaves the zone out when the runtime reports none", () => {
    stubZone(undefined);
    expect(getLocalTimeZone()).toBeUndefined();
    expect(checkinTimezoneParams()).toBeUndefined();
    expect(checkinBody(2)).toEqual({ rating: 2 });
  });

  it("leaves the zone out when Intl throws", () => {
    vi.spyOn(Intl, "DateTimeFormat").mockImplementation(() => {
      throw new Error("no Intl");
    });
    expect(getLocalTimeZone()).toBeUndefined();
    expect(checkinBody(3)).toEqual({ rating: 3 });
  });
});
