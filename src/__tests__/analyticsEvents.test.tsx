import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

/* ============================================================================
   GA-01..GA-03: the events added for the GA key events and funnel.
   These tests use the REAL tracker (lib/analytics) with a mocked `gtag`, so
   they cover the whole chain: the call site, the consent gate and the param
   sanitiser. Each event must go out once, after the server said yes, with
   only its allowed params, and never without consent (web or native).
   ========================================================================= */

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
vi.mock("../hooks/useFormToken", () => ({ useFormToken: () => async () => "test-form-token" }));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", firstName: "Alice", email: "a@x.io" }, logout: vi.fn() }),
}));
const nativeState = vi.hoisted(() => ({ native: false }));
vi.mock("../lib/native", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/native")>()),
  isNativeApp: () => nativeState.native,
  getNativePlatform: () => (nativeState.native ? "android" : "web"),
}));

import api from "../services/api";
import {
  ALLOWED_EVENTS,
  initAnalytics,
  resetAnalyticsState,
  sanitizeEventParams,
  saveConsent,
  trackEvent,
} from "../lib/analytics";
import { QUIZ_NAMES, QUIZ_TITLES, quizEventParams, quizNameFor } from "../lib/analyticsParams";
import { TESTS } from "../components/discover/types";
import { ToastProvider } from "../components/ui";
import { useDashboard } from "../hooks/useDashboard";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { EligibilityBanner } from "../components/landing/sections/EligibilityBanner";
import { EligibilityModal } from "../components/booking/EligibilityModal";
import { ComingSoonModal } from "../components/dashboard/ComingSoonModal";
import { BoxBreathing } from "../pages/resources/tools";
import { HeroSection } from "../components/landing/HeroSection";
import { NextSteps } from "../components/discover/NextSteps";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const post = api.post as unknown as ReturnType<typeof vi.fn>;
type Gtag = (...args: unknown[]) => void;
let gtag: ReturnType<typeof vi.fn<Gtag>>;

/** Fresh tracker, a mocked gtag, and consent given or not. */
function setupGa(consent: boolean) {
  resetAnalyticsState();
  if (consent) saveConsent("accepted_all", { analytics: true });
  gtag = vi.fn<Gtag>();
  window.gtag = gtag;
  initAnalytics({ platform: "student", gaMeasurementId: "G-TEST123" });
}

const sent = (name: string) =>
  gtag.mock.calls.filter((c) => c[0] === "event" && c[1] === name).map((c) => c[2] as Record<string, unknown>);

/**
 * Added to every event: platform and environment by the sanitiser, and the
 * cleaned page context (page_location, page_referrer, page_title).
 */
const BASE_KEYS = ["environment", "page_location", "page_referrer", "page_title", "platform"];
const keysOf = (p: Record<string, unknown>) => Object.keys(p).sort();

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={["/dashboard"]}>
    <ToastProvider>{children}</ToastProvider>
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  document.cookie.split(";").forEach((c) => {
    const name = c.split("=")[0].trim();
    if (name) document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
  });
  nativeState.native = false;
  delete window.gtag;
  delete window.dataLayer;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("catalogue and fixed-value params", () => {
  it("allow-lists the new events and still has the GA-01 key events", () => {
    for (const e of ["onboarding_completed", "waitlist_joined", "check_in_completed", "breathing_completed", "quiz_completed"]) {
      expect(ALLOWED_EVENTS.has(e)).toBe(true);
    }
    // No journal feature exists in the app, so nothing could send this.
    expect(ALLOWED_EVENTS.has("journal_entry_saved")).toBe(false);
  });

  it("quiz_name comes from a fixed set that covers every Discover quiz", () => {
    expect(Object.keys(QUIZ_NAMES).sort()).toEqual(Object.keys(TESTS).sort());
    for (const name of Object.values(QUIZ_NAMES)) expect(name).toMatch(/^[a-z_]+$/);
    // No clinical label in GA reports, and the screener is not told apart.
    expect(Object.values(QUIZ_NAMES).join(" ")).not.toMatch(/phq|depress|anxiety|wellbeing/i);
    expect(QUIZ_NAMES.phq9).toBe("other");
    expect(quizNameFor("phq9")).toBe("other");
    expect(quizNameFor("strengths")).toBe("signature_strengths");
    expect(quizNameFor("Signature strengths")).toBe("other");
    expect(quizNameFor("toString")).toBe("other");
    expect(quizNameFor(undefined)).toBe("other");
  });

  it("QUIZ_TITLES matches the Discover quiz titles", () => {
    expect([...QUIZ_TITLES].sort()).toEqual(Object.values(TESTS).map((t) => t.title).sort());
  });

  it("the PHQ-9 screener sends other for both name and category", () => {
    expect(quizEventParams("phq9", "Self-check")).toEqual({ quiz_category: "other", quiz_name: "other" });
    expect(quizEventParams("values", "Values")).toEqual({ quiz_category: "Values", quiz_name: "what_matters_most" });
  });

  it("the sanitiser drops any mood or rating key", () => {
    expect(sanitizeEventParams({ rating: 4, mood: "low", mood_bucket: "low", hero_mood: 2, star_rating: 5 })).toEqual({});
  });

  it("the sanitiser never lets free text through quiz_name", () => {
    expect(sanitizeEventParams({ quiz_name: "a@b.com wrote this" })).toEqual({ quiz_name: "other" });
    expect(sanitizeEventParams({ quiz_name: "what_matters_most" })).toEqual({ quiz_name: "what_matters_most" });
  });
});

describe("consent gate", () => {
  it("sends nothing on the web before consent", () => {
    setupGa(false);
    trackEvent("check_in_completed");
    trackEvent("breathing_completed");
    expect(gtag.mock.calls.filter((c) => c[0] === "event")).toHaveLength(0);
  });

  it("sends nothing in the native app before the student says yes, and tags the platform after", () => {
    nativeState.native = true;
    setupGa(false);
    trackEvent("check_in_completed");
    expect(sent("check_in_completed")).toHaveLength(0);

    setupGa(true);
    trackEvent("check_in_completed");
    expect(sent("check_in_completed")).toEqual([expect.objectContaining({ platform: "android" })]);
  });
});

describe("GA-02: check_in_completed (daily mood)", () => {
  beforeEach(() => {
    get.mockResolvedValue({ data: { checkin: null, checkins: [], timeline: [], latestResult: null } });
  });

  it("fires once after the save, as a bare count: no rating, no mood", async () => {
    setupGa(true);
    post.mockResolvedValue({ data: {} });
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await act(() => result.current.handleDailyCheckin(2));

    const calls = sent("check_in_completed");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual(BASE_KEYS);
  });

  it("does not fire when the save fails", async () => {
    setupGa(true);
    post.mockRejectedValue(new Error("Network Error"));
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await act(() => result.current.handleDailyCheckin(5));
    expect(sent("check_in_completed")).toHaveLength(0);
  });

  it("does not fire without consent", async () => {
    setupGa(false);
    post.mockResolvedValue({ data: {} });
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await act(() => result.current.handleDailyCheckin(4));
    expect(sent("check_in_completed")).toHaveLength(0);
  });
});

describe("GA-03: quiz_completed carries quiz_name", () => {
  beforeEach(() => {
    get.mockResolvedValue({ data: { checkin: null, checkins: [], timeline: [], latestResult: null } });
  });

  it("sends the quiz slug and category once, never answers or scores", async () => {
    setupGa(true);
    post.mockResolvedValue({ data: { id: "r1" } });
    const { result } = renderHook(() => useDashboard(), { wrapper });
    const test = TESTS.strengths;
    await act(() => result.current.finishDiscoverTest("strengths", test, test.items!.map(() => 4)));

    const calls = sent("quiz_completed");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual([...BASE_KEYS, "quiz_category", "quiz_name"].sort());
    expect(calls[0].quiz_name).toBe("signature_strengths");
  });

  it("PHQ-9 screener: quiz_name and quiz_category are both other", async () => {
    setupGa(true);
    post.mockResolvedValue({ data: { id: "r1" } });
    const { result } = renderHook(() => useDashboard(), { wrapper });
    const test = TESTS.phq9;
    await act(() => result.current.finishDiscoverTest("phq9", test, test.items!.map(() => 0)));

    const calls = sent("quiz_completed");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual([...BASE_KEYS, "quiz_category", "quiz_name"].sort());
    expect(calls[0]).toMatchObject({ quiz_category: "other", quiz_name: "other" });
    expect(JSON.stringify(gtag.mock.calls)).not.toMatch(/self-check|phq/i);
  });

  it("PHQ-9 screener: the Retry path also sends other for both", async () => {
    setupGa(true);
    post.mockRejectedValueOnce(new Error("Network Error")).mockResolvedValue({ data: { id: "r1" } });
    const { result } = renderHook(() => useDashboard(), { wrapper });
    const test = TESTS.phq9;
    await act(() => result.current.finishDiscoverTest("phq9", test, test.items!.map(() => 0)));
    expect(sent("quiz_completed")).toHaveLength(0);

    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(sent("quiz_completed")).toHaveLength(1));
    expect(sent("quiz_completed")[0]).toMatchObject({ quiz_category: "other", quiz_name: "other" });
  });

  it("does not fire when the save fails", async () => {
    setupGa(true);
    post.mockRejectedValue(new Error("Network Error"));
    const { result } = renderHook(() => useDashboard(), { wrapper });
    const test = TESTS.values;
    await act(() => result.current.finishDiscoverTest("values", test, test.pairs!.map((p) => p[0].v)));
    expect(sent("quiz_completed")).toHaveLength(0);
  });
});

describe("GA-01: onboarding_completed (TalkMindly onboarding)", () => {
  function mockProfile() {
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile")
        return Promise.resolve({ data: { talkNickname: null, talkAvatar: null, talkBio: null, talkTermsAccepted: false } });
      if (url === "/talk/rooms") return Promise.resolve({ data: [{ id: "r1", name: "Exam stress", description: "x" }] });
      return Promise.resolve({ data: [] });
    });
  }

  it("fires once when the server accepts the rules, with feature_id only", async () => {
    setupGa(true);
    mockProfile();
    post.mockResolvedValue({ data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true } });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "I understand" }));
    expect(await screen.findByText("Exam stress")).toBeInTheDocument();

    const calls = sent("onboarding_completed");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual([...BASE_KEYS, "feature_id"].sort());
    expect(calls[0].feature_id).toBe("talkmindly");
    expect(JSON.stringify(calls[0])).not.toMatch(/Calm Fox|fox/);
  });

  it("does not fire when the save fails", async () => {
    setupGa(true);
    mockProfile();
    post.mockRejectedValue(new Error("taken"));
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "I understand" }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    await screen.findByText(/Nickname might already be in use/);
    expect(sent("onboarding_completed")).toHaveLength(0);
  });

  it("does not fire without consent", async () => {
    setupGa(false);
    mockProfile();
    post.mockResolvedValue({ data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true } });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByRole("button", { name: "I understand" }));
    expect(await screen.findByText("Exam stress")).toBeInTheDocument();
    expect(sent("onboarding_completed")).toHaveLength(0);
  });
});

describe("GA-01: waitlist_joined", () => {
  const EMAIL = "student@university.edu";

  async function submitBanner() {
    render(<EligibilityBanner />);
    fireEvent.change(screen.getByLabelText(/email address for counselling access updates/i), { target: { value: EMAIL } });
    const button = screen.getByRole("button", { name: /get the first scoop/i });
    fireEvent.click(button);
    fireEvent.click(button); // a second click while saving must not double count
  }

  it("landing banner: once after the server accepts, source only, no email", async () => {
    setupGa(true);
    post.mockResolvedValue({ data: { success: true, message: "You're on the list!" } });
    await submitBanner();
    await screen.findByText(/you're on the list!/i);

    const calls = sent("waitlist_joined");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual([...BASE_KEYS, "source"].sort());
    expect(calls[0].source).toBe("eligibility_banner");
    expect(JSON.stringify(gtag.mock.calls)).not.toContain(EMAIL);
  });

  it("landing banner: nothing when the server refuses", async () => {
    setupGa(true);
    post.mockRejectedValue(new Error("429"));
    await submitBanner();
    await screen.findByRole("alert");
    expect(sent("waitlist_joined")).toHaveLength(0);
  });

  it("landing banner: nothing without consent", async () => {
    setupGa(false);
    post.mockResolvedValue({ data: { success: true, message: "You're on the list!" } });
    await submitBanner();
    await screen.findByText(/you're on the list!/i);
    expect(sent("waitlist_joined")).toHaveLength(0);
  });

  it("booking eligibility modal: once, source only", async () => {
    setupGa(true);
    post.mockResolvedValue({ data: { success: true, message: "Done, you're in." } });
    render(<EligibilityModal open onClose={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText(/enter your student email\.\.\./i), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole("button", { name: /get the first scoop/i }));
    await screen.findByText(/done, you're in\./i);

    const calls = sent("waitlist_joined");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual([...BASE_KEYS, "source"].sort());
    expect(calls[0].source).toBe("eligibility_modal");
  });

  it("WriteMindly coming-soon sheet: once, source and feature only; nothing on failure", async () => {
    setupGa(true);
    post.mockRejectedValueOnce(new Error("500")).mockResolvedValueOnce({ data: {} });
    render(<ComingSoonModal show onClose={() => {}} feature="writemindly" />);
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: EMAIL } });
    fireEvent.click(screen.getByRole("button", { name: /notify me/i }));
    await screen.findByText(/failed to join waitlist/i);
    expect(sent("waitlist_joined")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: /notify me/i }));
    await screen.findByText(/you're on the list/i);
    const calls = sent("waitlist_joined");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual([...BASE_KEYS, "feature_id", "source"].sort());
    expect(calls[0]).toMatchObject({ source: "coming_soon", feature_id: "writemindly" });
  });
});

describe("GA-06: hero_mood_selected sends no rating", () => {
  it("fires once per pick with no params", () => {
    setupGa(true);
    render(<HeroSection />, { wrapper });
    fireEvent.click(screen.getByRole("button", { name: "Awful" }));

    const calls = sent("hero_mood_selected");
    expect(calls).toHaveLength(1);
    expect(keysOf(calls[0])).toEqual(BASE_KEYS);
  });

  it("does not fire without consent", () => {
    setupGa(false);
    render(<HeroSection />, { wrapper });
    fireEvent.click(screen.getByRole("button", { name: "Great" }));
    expect(sent("hero_mood_selected")).toHaveLength(0);
  });
});

describe("result_next_step does not depend on the result", () => {
  function clickNextStep(supportFirst: boolean) {
    const { unmount } = render(<NextSteps supportFirst={supportFirst} onOpen={() => {}} />, { wrapper });
    fireEvent.click(screen.getByRole("button"));
    unmount();
  }

  it("sends identical params for a support-first result and a normal one", () => {
    setupGa(true);
    clickNextStep(true);
    clickNextStep(false);

    const calls = sent("result_next_step");
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual(calls[1]);
    expect(keysOf(calls[0])).toEqual(BASE_KEYS);
    expect(JSON.stringify(calls)).not.toMatch(/sessionbooking|writemindly|counselor/i);
  });

  it("does not fire without consent", () => {
    setupGa(false);
    clickNextStep(true);
    expect(sent("result_next_step")).toHaveLength(0);
  });
});

describe("WriteMindly coming-soon sheet: double submit", () => {
  it("two submits in the same tick send one request and one event", async () => {
    setupGa(true);
    post.mockResolvedValue({ data: {} });
    render(<ComingSoonModal show onClose={() => {}} feature="writemindly" />);
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: "s@uni.edu" } });
    const form = screen.getByRole("button", { name: /notify me/i }).closest("form")!;
    act(() => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    await screen.findByText(/you're on the list/i);
    expect(post).toHaveBeenCalledTimes(1);
    expect(sent("waitlist_joined")).toHaveLength(1);
  });
});

describe("GA-02: breathing_completed (box breathing on /resources)", () => {
  it("fires once per run after one full box, with no params", () => {
    vi.useFakeTimers();
    setupGa(true);
    render(<BoxBreathing />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));

    act(() => vi.advanceTimersByTime(4000 * 3));
    expect(sent("breathing_completed")).toHaveLength(0);
    act(() => vi.advanceTimersByTime(4000));
    expect(sent("breathing_completed")).toHaveLength(1);
    expect(keysOf(sent("breathing_completed")[0])).toEqual(BASE_KEYS);

    act(() => vi.advanceTimersByTime(4000 * 12));
    expect(sent("breathing_completed")).toHaveLength(1);

    // Stop, then a new run counts again.
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => vi.advanceTimersByTime(4000 * 4));
    expect(sent("breathing_completed")).toHaveLength(2);
  });

  it("does not fire when stopped before a full box", () => {
    vi.useFakeTimers();
    setupGa(true);
    render(<BoxBreathing />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => vi.advanceTimersByTime(4000 * 3));
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    act(() => vi.advanceTimersByTime(4000 * 10));
    expect(sent("breathing_completed")).toHaveLength(0);
  });

  it("does not fire without consent", () => {
    vi.useFakeTimers();
    setupGa(false);
    render(<BoxBreathing />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    act(() => vi.advanceTimersByTime(4000 * 8));
    expect(sent("breathing_completed")).toHaveLength(0);
  });
});
