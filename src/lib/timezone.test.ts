import { afterEach, describe, expect, it, vi } from "vitest";
import { checkinBody, checkinTimezoneParams, getLocalTimeZone, storedTimeZone } from "./timezone";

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

describe("storedTimeZone", () => {
  it("returns a real IANA zone from the account", () => {
    expect(storedTimeZone({ timezone: "Asia/Kolkata" })).toBe("Asia/Kolkata");
  });

  it("treats the server default UTC as not chosen", () => {
    expect(storedTimeZone({ timezone: "UTC" })).toBeUndefined();
    expect(storedTimeZone({ timezone: "utc" })).toBeUndefined();
  });

  it("ignores missing, blank, non-string and invalid values", () => {
    expect(storedTimeZone(undefined)).toBeUndefined();
    expect(storedTimeZone(null)).toBeUndefined();
    expect(storedTimeZone({})).toBeUndefined();
    expect(storedTimeZone({ timezone: "  " })).toBeUndefined();
    expect(storedTimeZone({ timezone: 5 })).toBeUndefined();
    expect(storedTimeZone({ timezone: "Not/AZone" })).toBeUndefined();
  });
});
