import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, renderHook, act } from "@testing-library/react";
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
const trackEvent = vi.fn();
vi.mock("../lib/analytics", () => ({ trackEvent: (...a: unknown[]) => trackEvent(...a) }));

import { WriteMindlyTab } from "../components/dashboard/WriteMindlyTab";
import { useChatSession } from "../components/writemindly/useChatSession";
import { Composer } from "../components/writemindly/Composer";
import { computeKeyboard } from "../hooks/useKeyboardInset";
import { isNearBottom } from "../components/writemindly/scroll";

const renderTab = (props = {}) =>
  render(
    <MemoryRouter>
      <WriteMindlyTab {...props} />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("writemindlyAiConsent.v1", "granted");
  post.mockReset();
  get.mockReset();
  del.mockReset();
  trackEvent.mockReset();
  get.mockResolvedValue({ data: { remainingPercent: 100 } });
  del.mockResolvedValue({});
  post.mockResolvedValue({ data: { response: "I'm here.", remainingPercent: 90 } });
});

describe("keyboard maths", () => {
  it("reports the covered part of the page when iOS overlays the keyboard", () => {
    expect(computeKeyboard({ layoutHeight: 664, viewportHeight: 380, offsetTop: 0, baselineHeight: 664 })).toEqual({
      inset: 284,
      open: true,
    });
  });
  it("accounts for the visual viewport being panned", () => {
    expect(computeKeyboard({ layoutHeight: 664, viewportHeight: 380, offsetTop: 100, baselineHeight: 664 }).inset).toBe(184);
  });
  it("ignores a collapsing browser toolbar", () => {
    expect(computeKeyboard({ layoutHeight: 664, viewportHeight: 600, offsetTop: 0, baselineHeight: 664 })).toEqual({
      inset: 0,
      open: false,
    });
  });
  it("treats a shrunken webview (native resize) as open with no extra inset", () => {
    expect(computeKeyboard({ layoutHeight: 380, viewportHeight: 380, offsetTop: 0, baselineHeight: 664 })).toEqual({
      inset: 0,
      open: true,
    });
  });
});

describe("autoscroll rule", () => {
  it("is near the bottom within the threshold only", () => {
    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 520, clientHeight: 400 })).toBe(true);
    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 300, clientHeight: 400 })).toBe(false);
  });
});

describe("Composer", () => {
  const setup = (onSend = vi.fn(() => true)) => {
    render(<Composer onSend={onSend} sending={false} keyboardOpen={false} />);
    return { onSend, box: screen.getByLabelText("Your message") as HTMLTextAreaElement };
  };
  const coarse = (on: boolean) =>
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: on && q.includes("coarse"), addEventListener() {}, removeEventListener() {} }));

  it("keeps Send disabled until there is text", () => {
    const { box } = setup();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    fireEvent.change(box, { target: { value: "hi" } });
    expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
  });

  it("sends on Enter on desktop and clears the field; Shift+Enter does not send", () => {
    coarse(false);
    const { box, onSend } = setup();
    fireEvent.change(box, { target: { value: "hello" } });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSend).toHaveBeenCalledWith("hello");
    expect(box.value).toBe("");
    vi.unstubAllGlobals();
  });

  it("does not send on Enter on a touch device, only via the button", () => {
    coarse(true);
    const { box, onSend } = setup();
    fireEvent.change(box, { target: { value: "hello" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(onSend).toHaveBeenCalledWith("hello");
    vi.unstubAllGlobals();
  });

  it("keeps the words if the message was not accepted", () => {
    const { box } = setup(vi.fn(() => false));
    fireEvent.change(box, { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(box.value).toBe("hello");
  });
});

describe("WriteMindlyTab", () => {
  it("opens on a calm empty state with starters and no welcome bubble", () => {
    renderTab();
    expect(screen.getByText("What’s on your mind?")).toBeInTheDocument();
    expect(screen.getByText("Private and judgment-free")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /overwhelmed|overthinking|sleeping|vent/i })).toHaveLength(4);
    expect(screen.getByRole("log", { name: "Conversation" })).toHaveAttribute("aria-live", "polite");
  });

  it("sends a message, shows the typing indicator, then the reply, and hides the starters", async () => {
    let resolve!: (v: unknown) => void;
    post.mockReturnValue(new Promise((r) => (resolve = r)));
    renderTab();
    const box = screen.getByLabelText("Your message");
    fireEvent.change(box, { target: { value: "hello there" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("hello there")).toBeInTheDocument();
    expect(screen.getByTestId("typing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /overwhelmed/i })).not.toBeInTheDocument();
    expect(trackEvent).toHaveBeenCalledWith("writemindly_message_sent");
    await act(async () => resolve({ data: { response: "I'm here.", remainingPercent: 90 } }));
    expect(await screen.findByText("I'm here.")).toBeInTheDocument();
    expect(screen.queryByTestId("typing")).not.toBeInTheDocument();
  });

  it("keeps a failed message with a Retry button and resends it", async () => {
    post.mockRejectedValueOnce(new Error("offline"));
    renderTab();
    fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "are you there" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't reach the server/i);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("I'm here.")).toBeInTheDocument();
    expect(screen.getAllByText("are you there")).toHaveLength(1);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("shows the low-quota hint only when allowance is low", async () => {
    get.mockResolvedValue({ data: { remainingPercent: 12 } });
    renderTab();
    expect(await screen.findByText(/About 12% of today/)).toBeInTheDocument();
  });

  it("shows the daily-limit notice at zero", async () => {
    get.mockResolvedValue({ data: { remainingPercent: 0 } });
    renderTab();
    expect(await screen.findByText(/used all of today/)).toBeInTheDocument();
  });

  it("keeps an always-visible crisis helplines link in the top bar, before and after consent", () => {
    const { unmount } = renderTab();
    const link = screen.getByRole("link", { name: "Crisis helplines" });
    expect(link).toHaveAttribute("href", "/crisis");
    expect(link).toHaveTextContent("Help");
    unmount();
    localStorage.clear();
    renderTab();
    expect(screen.getByRole("link", { name: "Crisis helplines" })).toHaveAttribute("href", "/crisis");
  });

  it("has a back button only when the dashboard supplies one", () => {
    const onBack = vi.fn();
    renderTab({ onBack });
    fireEvent.click(screen.getByRole("button", { name: "Back to dashboard" }));
    expect(onBack).toHaveBeenCalled();
  });

  it("puts new chat, quota, privacy and helplines in the menu, and confirms before clearing", async () => {
    renderTab();
    fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await screen.findByText("I'm here.");
    fireEvent.click(screen.getByRole("button", { name: "More options" }));
    expect(await screen.findByText(/% left\./)).toBeInTheDocument();
    expect(screen.getByText("How your data is handled")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Helplines" })).toHaveAttribute("href", "/crisis");
    fireEvent.click(screen.getByRole("button", { name: "New chat" }));
    fireEvent.click(await screen.findByRole("button", { name: "Start new chat" }));
    await waitFor(() => expect(screen.queryByText("I'm here.")).not.toBeInTheDocument());
    expect(screen.getByText("What’s on your mind?")).toBeInTheDocument();
    expect(del).toHaveBeenCalled();
  });
});

describe("useChatSession", () => {
  it("holds a message sent before consent and sends it only after allow", async () => {
    localStorage.clear();
    const { result } = renderHook(() => useChatSession());
    let accepted = true;
    act(() => {
      accepted = result.current.send("picked starter");
    });
    expect(accepted).toBe(false);
    expect(post).not.toHaveBeenCalled();
    expect(result.current.hasPending).toBe(true);
    act(() => result.current.allowAi());
    await waitFor(() => expect(post).toHaveBeenCalledWith("/chat/message", expect.objectContaining({ message: "picked starter" }), { timeout: 30_000 }));
    expect(trackEvent).toHaveBeenCalledWith("writemindly_ai_consent_granted");
  });

  it("drops a reply that lands after the student started a new chat", async () => {
    let resolve!: (v: unknown) => void;
    post.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => useChatSession());
    act(() => {
      result.current.send("hello");
    });
    act(() => result.current.startNewChat());
    await act(async () => resolve({ data: { response: "late", remainingPercent: 50 } }));
    expect(result.current.messages).toHaveLength(0);
    expect(result.current.isLoading).toBe(false);
  });
});
