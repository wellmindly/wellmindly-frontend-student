import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { counselorInitials } from "../components/booking/names";
import { sessionIcs } from "../components/booking/calendar";
import { availabilityByDay, nextOpenDay } from "../components/booking/rangeAvailability";
import { SlotGrid } from "../components/booking/SlotGrid";
import { MySessionsList } from "../components/booking/MySessionsList";
import { CounselorRow } from "../components/booking/CounselorRow";
import type { BookedSession, Counselor } from "../components/booking/types";

describe("counselor names", () => {
  it.each([
    ["Dr. Asha Menon", "AM"],
    ["dr asha menon", "AM"],
    ["Prof. Ravi K Iyer", "RI"],
    ["Mx Sam Lee", "SL"],
    ["Asha", "A"],
    ["Dr.", "D"],
  ])("%s -> %s", (name, initials) => {
    expect(counselorInitials(name)).toBe(initials);
  });

  it("the counselor row shows the full display name, with initials that skip the title", () => {
    const counselor = (id: string, name: string) =>
      ({ id, userId: id, name, credentials: "", specializations: [], bio: "", avatarUrl: "", averageRating: null, totalReviews: 0 }) as Counselor;
    render(
      <CounselorRow
        counselors={[counselor("c1", "Dr. Asha Menon"), counselor("c2", "Asha Rao")]}
        selectedId={null}
        onSelect={() => {}}
      />,
    );
    expect(screen.getByRole("radio", { name: "Dr. Asha Menon" })).toHaveTextContent("AMDr. Asha Menon");
    // Two counselors with one first name stay tell-apart-able.
    expect(screen.getByRole("radio", { name: "Asha Rao" })).toHaveTextContent("ARAsha Rao");
  });
});

describe("Add to calendar", () => {
  const session: BookedSession = {
    id: "abc123",
    status: "CONFIRMED",
    startTime: "2026-12-13T08:05:00.000Z",
    endTime: "2026-12-13T08:55:00.000Z",
    meetingLink: "https://meet.jit.si/wellmindly-counseling-secret",
  };

  it("builds a UTC event with a neutral title and no meeting link", () => {
    const ics = sessionIcs(session, "Asha Menon", new Date("2026-12-10T00:00:00Z"))!;
    expect(ics).toContain("DTSTART:20261213T080500Z");
    expect(ics).toContain("DTEND:20261213T085500Z");
    expect(ics).toContain("SUMMARY:Session with Asha Menon");
    expect(ics).toContain("UID:abc123@wellmindly.com");
    expect(ics).not.toContain("meet.jit.si");
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });

  it("defaults to an hour without an end, and refuses a bad start", () => {
    expect(sessionIcs({ ...session, endTime: undefined }, "A")).toContain("DTEND:20261213T090500Z");
    expect(sessionIcs({ ...session, startTime: "nope" }, "A")).toBeNull();
  });
});

describe("upcoming session card", () => {
  const T0 = new Date("2026-06-01T10:00:00Z").getTime();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  const list = (s: BookedSession, onOpenCancel = vi.fn(), onOpenFeedback = vi.fn()) =>
    render(
      <MySessionsList
        loadingMySessions={false}
        mySessions={[s]}
        onOpenFeedback={onOpenFeedback}
        onOpenCancel={onOpenCancel}
        cancelStatusMessage={null}
        onBook={() => {}}
      />,
    );

  it("leads with a disabled Join, then Add to calendar and Cancel", () => {
    const onCancel = vi.fn();
    list(
      {
        id: "s1",
        status: "CONFIRMED",
        startTime: new Date(T0 + 2 * 3600_000).toISOString(),
        endTime: new Date(T0 + 3 * 3600_000).toISOString(),
        meetingLink: "https://meet.example/room",
        counselor: { user: { firstName: "Asha", lastName: "Rao" } },
      },
      onCancel,
    );
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    expect(buttons[0]).toMatch(/^Join at /);
    expect(buttons).toContain("Add to calendar");
    expect(buttons[buttons.length - 1]).toBe("Cancel");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
  });

  it("a finished session asks to Rate session", () => {
    const onFeedback = vi.fn();
    list(
      {
        id: "s2",
        status: "CONFIRMED",
        startTime: new Date(T0 - 5 * 3600_000).toISOString(),
        endTime: new Date(T0 - 4 * 3600_000).toISOString(),
        meetingLink: "https://meet.example/room",
      },
      vi.fn(),
      onFeedback,
    );
    fireEvent.click(screen.getByRole("button", { name: "Rate session" }));
    expect(onFeedback).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Add to calendar" })).toBeNull();
  });
});

describe("booking with nothing free", () => {
  const day = (iso: string) => iso.slice(0, 10);
  const days = ["2030-01-01", "2030-01-02", "2030-01-03"];
  const res = (slots: Array<{ startTime: string; counselorId: string; isAvailable: boolean }>) => ({
    data: { data: [{ id: "x", slots }] },
  });

  it("finds the next day with a free time, for one counselor or anyone", () => {
    const avail = availabilityByDay(
      [
        res([
          { startTime: "2030-01-02T12:00:00Z", counselorId: "c1", isAvailable: false },
          { startTime: "2030-01-03T12:00:00Z", counselorId: "c2", isAvailable: true },
        ]),
      ],
      days.map(day),
      new Date("2029-12-31T00:00:00Z").getTime(),
    );
    expect(nextOpenDay(avail, days, "2030-01-01", null)).toBe("2030-01-03");
    expect(nextOpenDay(avail, days, "2030-01-01", "c1")).toBeNull();
  });

  const empty = (over: Partial<NonNullable<Parameters<typeof SlotGrid>[0]["emptyRange"]>>) =>
    render(
      <SlotGrid
        loading={false}
        slots={[]}
        selectedSlot={null}
        onSelectSlot={() => {}}
        filtered={!!over.counselorName}
        emptyRange={{ checking: false, rangeDays: 14, counselorName: null, nextDay: null, rangeEmpty: false, ...over }}
      />,
    );

  it("points at the next free date", () => {
    const go = vi.fn();
    empty({ nextDay: { label: "Friday, January 3", onGo: go } });
    expect(screen.getByText("The next free date is Friday, January 3.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show Friday, January 3" }));
    expect(go).toHaveBeenCalled();
  });

  it("says when a counselor has nothing for two weeks and offers Any counselor", () => {
    const any = vi.fn();
    empty({ rangeEmpty: true, counselorName: "Dr. Asha Menon", onAnyCounselor: any });
    expect(screen.getByText("Dr. Asha Menon has no open times in the next 2 weeks")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Any counselor" }));
    expect(any).toHaveBeenCalled();
  });

  it("says plainly when nobody has times, without a button to nowhere", () => {
    empty({ rangeEmpty: true });
    expect(screen.getByText("No open times in the next 2 weeks")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
