import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";

const post = vi.fn();
const get = vi.fn();
const del = vi.fn();
vi.mock("../services/api", () => ({
  default: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    delete: (...a: unknown[]) => del(...a),
  },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

import { WriteMindlyTab } from "../components/dashboard/WriteMindlyTab";
import { clearChat, loadChat, saveChat } from "../components/writemindly/chatStore";

const tab = () => (
  <MemoryRouter>
    <WriteMindlyTab />
  </MemoryRouter>
);

async function say(text: string) {
  const box = await screen.findByLabelText("Your message");
  fireEvent.change(box, { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("writemindlyAiConsent.v1", "granted");
  localStorage.setItem("user", JSON.stringify({ id: "stu-1" }));
  Element.prototype.scrollIntoView = vi.fn();
  post.mockReset();
  get.mockReset();
  del.mockReset();
  get.mockResolvedValue({ data: { remainingPercent: 100 } });
  del.mockResolvedValue({});
  post.mockResolvedValue({ data: { response: "I'm here.", remainingPercent: 90 } });
});

describe("WriteMindly keeps the conversation while the tab is away", () => {
  it("restores messages after the tab unmounts and remounts, and sends them as history", async () => {
    const first = render(tab());
    await say("hello there");
    expect(await screen.findByText("I'm here.")).toBeInTheDocument();
    first.unmount();

    render(tab());
    expect(await screen.findByText("hello there")).toBeInTheDocument();
    expect(screen.getByText("I'm here.")).toBeInTheDocument();
    await say("second");
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    const body = post.mock.calls[1][1];
    expect(body.history).toEqual([
      { sender: "user", text: "hello there" },
      { sender: "model", text: "I'm here." },
    ]);
    expect(body.sessionId).toBe(post.mock.calls[0][1].sessionId);
  });

  it("still renders the helpline card on a restored crisis reply", async () => {
    post.mockResolvedValue({ data: { response: "I am here with you.", crisis: true, remainingPercent: 90 } });
    const first = render(tab());
    await say("hard night");
    await screen.findByRole("region", { name: /helpline support/i });
    first.unmount();
    render(tab());
    expect(await screen.findByRole("region", { name: /helpline support/i })).toBeInTheDocument();
    expect(screen.getByText("I am here with you.")).toBeInTheDocument();
  });

  it("offers Retry for a message whose reply never arrived", async () => {
    post.mockReturnValue(new Promise(() => {}));
    const first = render(tab());
    await say("are you there");
    await screen.findByText("are you there");
    first.unmount();
    render(tab());
    expect(await screen.findByText("are you there")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("clears the stored conversation on Start new chat", async () => {
    render(tab());
    await say("hello");
    await screen.findByText("I'm here.");
    expect(sessionStorage.getItem("writemindlyChat.v1")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /options|menu/i }));
    fireEvent.click(await screen.findByRole("button", { name: /new chat/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Start new chat" }));
    await waitFor(() => expect(sessionStorage.getItem("writemindlyChat.v1")).toBeNull());
  });

  it("never writes the conversation to localStorage", async () => {
    render(tab());
    await say("private thought");
    await screen.findByText("I'm here.");
    const all = Object.keys(localStorage).map((k) => localStorage.getItem(k)).join("|");
    expect(all).not.toContain("private thought");
  });
});

describe("chatStore", () => {
  const msg = { id: "m1", sender: "model" as const, text: "hi", timestamp: new Date("2026-01-01T10:00:00Z") };

  it("round-trips messages with real Date timestamps", () => {
    saveChat({ sessionId: "s", messages: [msg], remainingPercent: 40 });
    const back = loadChat();
    expect(back?.messages[0].timestamp).toBeInstanceOf(Date);
    expect(back?.remainingPercent).toBe(40);
  });

  it("ignores and drops a conversation that belongs to another student", () => {
    saveChat({ sessionId: "s", messages: [msg], remainingPercent: 40 });
    localStorage.setItem("user", JSON.stringify({ id: "stu-2" }));
    expect(loadChat()).toBeNull();
    expect(sessionStorage.getItem("writemindlyChat.v1")).toBeNull();
  });

  it("clearChat removes it, and corrupt data is tolerated", () => {
    saveChat({ sessionId: "s", messages: [msg], remainingPercent: 40 });
    clearChat();
    expect(loadChat()).toBeNull();
    sessionStorage.setItem("writemindlyChat.v1", "{nope");
    expect(loadChat()).toBeNull();
  });
});

describe("sign-out", () => {
  it("drops the stored conversation", async () => {
    const { AuthProvider, useAuth } = await import("../context/AuthContext");
    const { act } = await import("@testing-library/react");
    let out: () => void = () => {};
    function Probe() {
      out = useAuth().logout;
      return null;
    }
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    saveChat({
      sessionId: "s",
      messages: [{ id: "m1", sender: "user", text: "secret", timestamp: new Date() }],
      remainingPercent: 50,
    });
    expect(sessionStorage.getItem("writemindlyChat.v1")).not.toBeNull();
    act(() => out());
    expect(sessionStorage.getItem("writemindlyChat.v1")).toBeNull();
  });
});
