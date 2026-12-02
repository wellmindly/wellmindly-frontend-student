import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { AxiosError } from "axios";
import type { ReactNode } from "react";

const post = vi.fn();
const get = vi.fn();
vi.mock("../services/api", async () => {
  const actual = await vi.importActual<typeof import("../services/api")>("../services/api");
  return {
    ...actual,
    default: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a), delete: vi.fn().mockResolvedValue({}) },
  };
});
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

import realApi, { apiErrorMessage } from "../services/api";
import { TIMEOUT_MESSAGE, REQUEST_TIMEOUT_MS, SLOW_REQUEST_TIMEOUT_MS } from "../services/requestTimeouts";
import { WriteMindlyTab } from "../components/dashboard/WriteMindlyTab";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { ToastProvider } from "../components/ui";

const wrap = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <ToastProvider>{children}</ToastProvider>
  </MemoryRouter>
);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("writemindlyAiConsent.v1", "granted");
  post.mockReset();
  get.mockReset();
  get.mockResolvedValue({ data: { remainingPercent: 100 } });
});

describe("request timeouts", () => {
  it("the shared client gives up after 15 s", () => {
    expect(REQUEST_TIMEOUT_MS).toBe(15_000);
    expect(SLOW_REQUEST_TIMEOUT_MS).toBe(30_000);
    expect(realApi).toBeDefined();
  });

  it("a timeout reads as 'took too long', not a raw axios message", () => {
    const err = new AxiosError("timeout of 15000ms exceeded", "ECONNABORTED");
    expect(apiErrorMessage(err, "Failed")).toBe(TIMEOUT_MESSAGE);
  });

  it("a timed-out chat message shows the retry state with the new wording", async () => {
    post.mockRejectedValue(new AxiosError("timeout of 30000ms exceeded", "ECONNABORTED"));
    render(<WriteMindlyTab />, { wrapper: wrap });
    const box = await screen.findByLabelText("Your message");
    fireEvent.change(box, { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText(/That took too long/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(post.mock.calls[0][2]).toEqual({ timeout: SLOW_REQUEST_TIMEOUT_MS });
  });
});

describe("AI unavailable and time zone", () => {
  it("a 503 'unavailable' says the message was not counted and offers Retry", async () => {
    post.mockRejectedValue(
      Object.assign(new Error("503"), {
        isAxiosError: true,
        response: { status: 503, data: { unavailable: true, remainingPercent: 70, crisis: false } },
      }),
    );
    render(<WriteMindlyTab />, { wrapper: wrap });
    fireEvent.change(await screen.findByLabelText("Your message"), { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText(/wasn't counted/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("sends the device time zone with the message and the limits read", async () => {
    post.mockResolvedValue({ data: { response: "hi", remainingPercent: 90 } });
    render(<WriteMindlyTab />, { wrapper: wrap });
    fireEvent.change(await screen.findByLabelText("Your message"), { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(post.mock.calls[0][1].timezone).toBe(tz);
    expect(get.mock.calls[0][1]).toEqual({ params: { timezone: tz } });
  });
});

describe("AI chat composer", () => {
  it("never cuts a message off: the count shows near the server cap and goes red past it", async () => {
    render(<WriteMindlyTab />, { wrapper: wrap });
    const box = (await screen.findByLabelText("Your message")) as HTMLTextAreaElement;
    expect(box.maxLength).toBe(-1);
    expect(screen.queryByText(/ \/ 4000/)).not.toBeInTheDocument();
    fireEvent.change(box, { target: { value: "a".repeat(3300) } });
    expect(screen.getByText("3300 / 4000")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "a".repeat(4100) } });
    expect(box.value.length).toBe(4100);
    expect(screen.getByText(/shorten to 4000 characters/i)).toBeInTheDocument();
  });

  it("at 0% the composer stays on, with the notice, a helpline link and no starters", async () => {
    get.mockResolvedValue({ data: { remainingPercent: 0 } });
    render(<WriteMindlyTab />, { wrapper: wrap });
    expect(await screen.findByText(/back tomorrow/i, { selector: "p" })).toBeInTheDocument();
    expect(screen.getByLabelText("Your message")).toBeEnabled();
    expect(screen.getByRole("link", { name: "See helplines near you" })).toHaveAttribute("href", "/crisis");
    expect(screen.queryByRole("button", { name: /Overwhelmed with coursework/ })).not.toBeInTheDocument();
  });

  it("at 0% a crisis phrase is still sent and the crisis card shows", async () => {
    get.mockResolvedValue({ data: { remainingPercent: 0 } });
    post.mockResolvedValue({
      data: { response: "I am here with you.", crisis: true, crisisUrl: "/crisis", remainingPercent: 0 },
    });
    render(<WriteMindlyTab />, { wrapper: wrap });
    await screen.findByText(/back tomorrow/i, { selector: "p" });
    fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "I want to end my life" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].message).toBe("I want to end my life");
    expect(await screen.findByText("I am here with you.")).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: /helpline support/i })).toBeInTheDocument();
  });
});

describe("TalkMindly nickname", () => {
  const profile = { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true };
  const setup = () =>
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile") return Promise.resolve({ data: profile });
      if (url === "/talk/rooms") return Promise.resolve({ data: [{ id: "r1", name: "Exam stress", description: "" }] });
      return Promise.resolve({ data: [] });
    });

  it("warns against real names and emails, and shows the server's reason when it refuses", async () => {
    setup();
    post.mockRejectedValue(
      Object.assign(new Error("bad"), {
        isAxiosError: true,
        response: { status: 400, data: { error: "Nickname cannot be an email address or a handle. Pick a name that is not yours." } },
      }),
    );
    render(<TalkMindlyTab />, { wrapper: wrap });
    fireEvent.click(await screen.findByRole("button", { name: "Change nickname" }));
    expect(await screen.findByText(/Don't use your real name or email/)).toBeInTheDocument();
    const input = screen.getByLabelText(/Your nickname/) as HTMLInputElement;
    expect(input.maxLength).toBe(24);
    fireEvent.change(input, { target: { value: "me@uni.edu" } });
    fireEvent.click(screen.getByRole("button", { name: "Save nickname" }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/talk/profile", { nickname: "me@uni.edu" }));
    expect(await screen.findByText(/cannot be an email address/)).toBeInTheDocument();
  });

  it("saves a new nickname and shows it", async () => {
    setup();
    post.mockResolvedValue({ data: { ...profile, talkNickname: "Quiet Owl" } });
    render(<TalkMindlyTab />, { wrapper: wrap });
    fireEvent.click(await screen.findByRole("button", { name: "Change nickname" }));
    fireEvent.change(screen.getByLabelText(/Your nickname/), { target: { value: "Quiet Owl" } });
    fireEvent.click(screen.getByRole("button", { name: "Save nickname" }));
    expect(await screen.findByText("Quiet Owl")).toBeInTheDocument();
  });
});
