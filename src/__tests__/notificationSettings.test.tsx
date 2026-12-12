import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { ReactNode } from "react";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), patch: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
const zone = vi.hoisted(() => ({ value: "Asia/Kolkata" as string | undefined }));
vi.mock("../lib/timezone", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/timezone")>()),
  getLocalTimeZone: () => zone.value,
}));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { NotificationSettings } from "../components/dashboard/NotificationSettings";
import { quietHoursError, SWITCHES } from "../lib/notificationPrefs";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const patch = api.patch as unknown as ReturnType<typeof vi.fn>;

const SERVER = {
  sessionReminders: true,
  talkReplies: true,
  dailyCheckIn: false,
  quizNudges: false,
  dailyReminderTime: "20:00",
  timezone: null as string | null,
  quietHoursStart: "22:00",
  quietHoursEnd: "08:00",
  updatedAt: null,
};

const wrapper = ({ children }: { children: ReactNode }) => <ToastProvider>{children}</ToastProvider>;

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function renderLoaded(prefs = SERVER) {
  get.mockResolvedValue({ data: { preferences: prefs } });
  render(<NotificationSettings />, { wrapper });
  return screen.findByRole("switch", { name: "Session reminders" });
}

beforeEach(() => {
  vi.clearAllMocks();
  zone.value = "Asia/Kolkata";
  localStorage.removeItem("user");
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem("user");
});

function signInWithZone(timezone: unknown) {
  localStorage.setItem("user", JSON.stringify({ id: "u1", role: "STUDENT", timezone }));
}

describe("quietHoursError", () => {
  it("accepts a different start and end, overnight included", () => {
    expect(quietHoursError("22:00", "08:00")).toBeNull();
    expect(quietHoursError("13:00", "14:30")).toBeNull();
  });
  it("refuses equal times and incomplete values", () => {
    expect(quietHoursError("22:00", "22:00")).toMatch(/different times/);
    expect(quietHoursError("", "08:00")).toMatch(/full time/);
    expect(quietHoursError("24:00", "08:00")).toMatch(/full time/);
  });
});

describe("Notification settings", () => {
  it("loads the server's settings into real switches, with the phone-notification note", async () => {
    await renderLoaded({ ...SERVER, talkReplies: false });
    expect(get).toHaveBeenCalledWith("/notifications/preferences");
    expect(screen.getByRole("switch", { name: "Session reminders" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("switch", { name: "TalkMindly replies" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByLabelText("From")).toHaveValue("22:00");
    expect(screen.getByLabelText("To")).toHaveValue("08:00");
    expect(
      screen.getByText("Phone notifications are coming in a later app update. Your choices are saved now."),
    ).toBeInTheDocument();
    // Nothing saved and no account zone: the server runs quiet hours in UTC, and
    // loading never writes, so the device zone is only offered.
    expect(screen.getByText(/Time zone: UTC\./)).toBeInTheDocument();
    expect(screen.queryByText(/from this device/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use Asia/Kolkata" })).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
    // No daily reminder switch yet (no sender).
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    expect(screen.getAllByRole("switch")).toHaveLength(SWITCHES.length);
    expect(screen.queryByText(/daily/i)).not.toBeInTheDocument();
  });

  it("Wellbeing check-in reminder: shown off by default with honest copy", async () => {
    await renderLoaded();
    const sw = screen.getByRole("switch", { name: "Wellbeing check-in reminder" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByText("A reminder two weeks after your Wellbeing check-in, so you can see how things compare."),
    ).toBeInTheDocument();
    // No promise that it follows every result.
    expect(document.body.textContent).not.toMatch(/every (result|check-in)|always/i);
  });

  it("Wellbeing check-in reminder: turning it on saves at once and sends only quizNudges", async () => {
    await renderLoaded();
    const sw = screen.getByRole("switch", { name: "Wellbeing check-in reminder" });
    const req = deferred<unknown>();
    patch.mockReturnValue(req.promise);
    fireEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true"); // optimistic
    expect(patch).toHaveBeenCalledWith("/notifications/preferences", { quizNudges: true });
    await act(async () => req.resolve({ data: { preferences: { ...SERVER, quizNudges: true } } }));
    expect(sw).toHaveAttribute("aria-checked", "true");
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });

  it("Wellbeing check-in reminder: a failed save turns it back off and says so", async () => {
    await renderLoaded();
    const sw = screen.getByRole("switch", { name: "Wellbeing check-in reminder" });
    patch.mockRejectedValue(Object.assign(new Error("500"), { response: { status: 500 } }));
    fireEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(sw).toHaveAttribute("aria-checked", "false"));
    expect(screen.getByText("Couldn't save that. Check your connection and try again.")).toBeInTheDocument();
  });

  it("shows an error with Try again when loading fails, and recovers", async () => {
    get.mockRejectedValueOnce(new Error("Network Error")).mockResolvedValueOnce({ data: { preferences: SERVER } });
    render(<NotificationSettings />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("switch", { name: "Session reminders" })).toBeInTheDocument();
  });

  it("toggle: flips at once, sends only that field, and confirms", async () => {
    const sw = await renderLoaded();
    const req = deferred<unknown>();
    patch.mockReturnValue(req.promise);

    fireEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "false"); // optimistic
    // No time zone rides along: it is only saved from the Use button.
    expect(patch).toHaveBeenCalledWith("/notifications/preferences", { sessionReminders: false });

    // A second click while saving does not send a second request.
    fireEvent.click(sw);
    expect(patch).toHaveBeenCalledTimes(1);

    await act(async () => req.resolve({ data: { preferences: { ...SERVER, sessionReminders: false } } }));
    expect(sw).toHaveAttribute("aria-checked", "false");
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(screen.getByText(/Time zone: UTC\./)).toBeInTheDocument();
  });

  it("time zone: with nothing saved, Use <device zone> saves it and the hint follows", async () => {
    await renderLoaded();
    patch.mockResolvedValue({ data: { preferences: { ...SERVER, timezone: "Asia/Kolkata" } } });
    fireEvent.click(screen.getByRole("button", { name: "Use Asia/Kolkata" }));
    expect(patch).toHaveBeenCalledWith("/notifications/preferences", { timezone: "Asia/Kolkata" });
    expect(await screen.findByText(/Time zone: Asia\/Kolkata\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
  });

  it("time zone: a failed Use <device zone> goes back to UTC", async () => {
    await renderLoaded();
    patch.mockRejectedValue(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Use Asia/Kolkata" }));
    expect(await screen.findByText("Couldn't save that. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.getByText(/Time zone: UTC\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use Asia/Kolkata" })).toBeInTheDocument();
  });

  it.each([["UTC"], ["Etc/UTC"], [undefined]])(
    "time zone: no button when the device zone is %s",
    async (tz) => {
      zone.value = tz;
      await renderLoaded();
      expect(screen.getByText(/Time zone: UTC\./)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
    },
  );

  it("rollback: a failed save puts the switch back and says so", async () => {
    const sw = await renderLoaded();
    patch.mockRejectedValue(Object.assign(new Error("500"), { response: { status: 500 } }));
    fireEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "false");
    await waitFor(() => expect(sw).toHaveAttribute("aria-checked", "true"));
    expect(await screen.findByText(/Couldn't save that/)).toBeInTheDocument();
  });

  it("a 401 rolls back without a toast (the session-expiry flow takes over)", async () => {
    const sw = await renderLoaded();
    patch.mockRejectedValue(Object.assign(new Error("401"), { response: { status: 401 } }));
    fireEvent.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute("aria-checked", "true"));
    expect(screen.queryByText(/Couldn't save that/)).not.toBeInTheDocument();
  });

  it("quiet hours: saves a changed time on blur", async () => {
    await renderLoaded({ ...SERVER, timezone: "Europe/London" });
    patch.mockResolvedValue({ data: { preferences: { ...SERVER, timezone: "Europe/London", quietHoursStart: "23:30" } } });
    const from = screen.getByLabelText("From");
    fireEvent.change(from, { target: { value: "23:30" } });
    expect(patch).not.toHaveBeenCalled(); // not while typing
    fireEvent.blur(from);
    expect(patch).toHaveBeenCalledWith("/notifications/preferences", { quietHoursStart: "23:30" });
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(screen.getByText(/Europe\/London/)).toBeInTheDocument();
  });

  it("quiet hours: equal start and end is refused before any request", async () => {
    await renderLoaded();
    const to = screen.getByLabelText("To");
    fireEvent.change(to, { target: { value: "22:00" } });
    fireEvent.blur(to);
    expect(await screen.findByRole("alert")).toHaveTextContent(/different times/);
    expect(to).toHaveAttribute("aria-invalid", "true");
    expect(patch).not.toHaveBeenCalled();
  });

  it("quiet hours: a failed save puts the old time back", async () => {
    await renderLoaded();
    patch.mockRejectedValue(new Error("Network Error"));
    const from = screen.getByLabelText("From");
    fireEvent.change(from, { target: { value: "21:00" } });
    fireEvent.blur(from);
    await waitFor(() => expect(from).toHaveValue("22:00"));
    expect(await screen.findByText(/Couldn't save that/)).toBeInTheDocument();
  });

  it("an unchanged time sends nothing", async () => {
    await renderLoaded();
    fireEvent.blur(screen.getByLabelText("From"));
    expect(patch).not.toHaveBeenCalled();
  });

  it("quiet hours copy says session pushes still come through", async () => {
    await renderLoaded();
    expect(
      screen.getByText(
        /^No non-urgent notifications between these times\. Session bookings, changes and reminders still come through\./,
      ),
    ).toBeInTheDocument();
  });

  it("time zone: shows the saved zone, and no button when the device agrees", async () => {
    await renderLoaded({ ...SERVER, timezone: "Asia/Kolkata" });
    expect(screen.getByText(/Time zone: Asia\/Kolkata\./)).toBeInTheDocument();
    expect(screen.queryByText(/from this device/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
  });

  it("time zone: after travel, Use <device zone> saves it optimistically", async () => {
    await renderLoaded({ ...SERVER, timezone: "Europe/London" });
    const req = deferred<unknown>();
    patch.mockReturnValue(req.promise);
    fireEvent.click(screen.getByRole("button", { name: "Use Asia/Kolkata" }));
    expect(patch).toHaveBeenCalledWith("/notifications/preferences", { timezone: "Asia/Kolkata" });
    expect(screen.getByText(/Time zone: Asia\/Kolkata\./)).toBeInTheDocument(); // optimistic
    await act(async () => req.resolve({ data: { preferences: { ...SERVER, timezone: "Asia/Kolkata" } } }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
  });

  it("time zone: a failed Use <device zone> puts the saved zone back", async () => {
    await renderLoaded({ ...SERVER, timezone: "Europe/London" });
    patch.mockRejectedValue(new Error("Network Error"));
    fireEvent.click(screen.getByRole("button", { name: "Use Asia/Kolkata" }));
    expect(await screen.findByText(/Couldn't save that/)).toBeInTheDocument();
    expect(screen.getByText(/Time zone: Europe\/London\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use Asia/Kolkata" })).toBeInTheDocument();
  });

  it("time zone: with no saved zone, shows the account zone, and a change sends no zone", async () => {
    signInWithZone("Asia/Kolkata");
    patch.mockResolvedValue({ data: { preferences: { ...SERVER, talkReplies: false } } });
    await renderLoaded();
    expect(screen.getByText(/Time zone: Asia\/Kolkata\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument(); // device agrees
    fireEvent.click(screen.getByRole("switch", { name: "TalkMindly replies" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/notifications/preferences", { talkReplies: false }));
  });

  it("time zone: the Use <device zone> offer compares against the account zone", async () => {
    signInWithZone("Europe/London");
    patch.mockResolvedValue({ data: { preferences: { ...SERVER, timezone: "Asia/Kolkata" } } });
    await renderLoaded();
    expect(screen.getByText(/Time zone: Europe\/London\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Use Asia/Kolkata" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/notifications/preferences", { timezone: "Asia/Kolkata" }));
    expect(await screen.findByText(/Time zone: Asia\/Kolkata\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
  });

  it("time zone: a failed Use <device zone> goes back to the account zone", async () => {
    signInWithZone("Europe/London");
    patch.mockRejectedValue(new Error("offline"));
    await renderLoaded();
    fireEvent.click(screen.getByRole("button", { name: "Use Asia/Kolkata" }));
    expect(await screen.findByText("Couldn't save that. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.getByText(/Time zone: Europe\/London\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use Asia/Kolkata" })).toBeInTheDocument();
  });

  it("time zone: a saved zone wins over the account zone", async () => {
    signInWithZone("Europe/London");
    await renderLoaded({ ...SERVER, timezone: "Asia/Kolkata" });
    expect(screen.getByText(/Time zone: Asia\/Kolkata\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Use / })).not.toBeInTheDocument();
  });

  it.each([["UTC"], ["Not/AZone"], [42], [undefined]])(
    "time zone: account zone %s is not a real choice, so the hint says UTC",
    async (tz) => {
      signInWithZone(tz);
      await renderLoaded();
      expect(screen.getByText(/Time zone: UTC\./)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Use Asia/Kolkata" })).toBeInTheDocument();
    },
  );

  it("time zone: a malformed stored user means UTC", async () => {
    localStorage.setItem("user", "{not json");
    await renderLoaded();
    expect(screen.getByText(/Time zone: UTC\./)).toBeInTheDocument();
  });

  it("copy keeps to the brand voice", async () => {
    await renderLoaded();
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/journey|wellness|mental health|resilien|transform|empower|coach/i);
    expect(text).toMatch(/counselor/);
  });
});
