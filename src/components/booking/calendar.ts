import type { BookedSession } from "./types";
import { isNativeApp } from "../../lib/native";

const MIN = 60 * 1000;

/** 20261213T080500Z */
function icsStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Commas, semicolons and backslashes are special in ICS text. */
function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
}

/**
 * One calendar event for a booked session, in UTC. The title stays neutral and
 * the meeting link is left out on purpose: calendars sync to shared and work
 * accounts, and the link is always one tap away in Sessions.
 */
export function sessionIcs(session: BookedSession, counselorName: string, now: Date = new Date()): string | null {
  const start = new Date(session.startTime);
  if (Number.isNaN(start.getTime())) return null;
  const endRaw = session.endTime ? new Date(session.endTime) : null;
  const end = endRaw && !Number.isNaN(endRaw.getTime()) ? endRaw : new Date(start.getTime() + 60 * MIN);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//WellMindly//Sessions//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${icsText(session.id)}@wellmindly.com`,
    `DTSTAMP:${icsStamp(now)}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsText(`Session with ${counselorName}`)}`,
    `DESCRIPTION:${icsText("Join from Sessions in WellMindly. Join opens 10 minutes before.")}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Session in 15 minutes",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

/**
 * Saves the .ics. Web: a normal download. Native: the WebView has no download
 * bridge, so the file goes to the app cache and the OS share sheet, which
 * offers the calendar app (the same route the PDF report takes).
 */
export async function saveSessionToCalendar(session: BookedSession, counselorName: string): Promise<void> {
  const ics = sessionIcs(session, counselorName);
  if (!ics) return;
  const fileName = `wellmindly-session-${session.id.slice(0, 8)}.ics`;
  if (isNativeApp()) {
    try {
      const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
        import("@capacitor/filesystem"),
        import("@capacitor/share"),
      ]);
      const { uri } = await Filesystem.writeFile({
        path: fileName,
        data: ics,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({ title: "Add to calendar", url: uri, dialogTitle: "Add to calendar" });
      return;
    } catch (err) {
      console.error("Native calendar share failed; falling back to a download:", err);
    }
  }
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
