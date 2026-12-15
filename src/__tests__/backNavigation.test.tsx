import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction, type Location } from "react-router-dom";
import type { ReactNode } from "react";

vi.mock("../services/api", () => ({
  default: { get: vi.fn().mockResolvedValue({ data: {} }), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, f: string) => f,
}));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", firstName: "Alice", email: "a@x.io" }, logout: vi.fn() }),
}));
vi.mock("../components/ui/PresenceSwap", () => ({
  PresenceSwap: ({ children }: { children: ReactNode }) => children,
}));

import { ToastProvider } from "../components/ui";
import { useDashboard, isTabEntry } from "../hooks/useDashboard";
import { registerInnerBack, runInnerBack } from "../lib/innerBack";
import { holdSessionEnd } from "../lib/sessionExpiry";
import { TestView } from "../components/discover/TestView";
import type { TestDef } from "../components/discover/types";

/* ------------------------------------------------------------------ harness */

type Db = ReturnType<typeof useDashboard>;
const h: { db?: Db; navigate?: NavigateFunction; location?: Location } = {};

// Every activeTab a render produced, in order (reset per test by mount).
let renders: string[] = [];

function Probe() {
  h.db = useDashboard();
  renders.push(h.db.activeTab);
  h.navigate = useNavigate();
  h.location = useLocation();
  return null;
}

function mount(entries: string[]) {
  renders = [];
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <ToastProvider>
        <Probe />
      </ToastProvider>
    </MemoryRouter>,
  );
}

const where = () => `${h.location!.pathname}${h.location!.search}`;
const back = () => act(() => h.navigate!(-1));

/* -------------------------------------------------------------- the rule */

describe("dashboard history: back from any tab goes Home, back from Home leaves", () => {
  beforeEach(() => localStorage.clear());

  it("tab switches replace one entry over Home", async () => {
    mount(["/before", "/dashboard"]);
    act(() => h.db!.setActiveTab("talkmindly"));
    act(() => h.db!.setActiveTab("sessionbooking"));
    act(() => h.db!.setActiveTab("assessments"));
    expect(where()).toBe("/dashboard?tab=assessments");
    expect(isTabEntry(h.location!.state)).toBe(true);

    back();
    await waitFor(() => expect(h.db!.activeTab).toBe("overview"));
    expect(where()).toBe("/dashboard");

    back();
    await waitFor(() => expect(where()).toBe("/before"));
  });

  it("a tab switch never flicks back to the previous tab while the URL catches up", async () => {
    mount(["/before", "/dashboard"]);
    act(() => h.db!.setActiveTab("talkmindly"));
    await waitFor(() => expect(where()).toBe("/dashboard?tab=talkmindly"));
    act(() => h.db!.setActiveTab("sessionbooking"));
    await waitFor(() => expect(where()).toBe("/dashboard?tab=sessionbooking"));
    // The router commits the URL a render after the tab state; reconciling on
    // that render used to render the old tab again for one frame.
    expect(renders.filter((t, i) => t !== renders[i - 1])).toEqual(["overview", "talkmindly", "sessionbooking"]);
  });

  it("Home from a tab steps back, so it adds no entry", async () => {
    mount(["/before", "/dashboard"]);
    act(() => h.db!.setActiveTab("profile"));
    act(() => h.db!.setActiveTab("overview"));
    await waitFor(() => expect(h.db!.activeTab).toBe("overview"));
    expect(where()).toBe("/dashboard");
    back();
    await waitFor(() => expect(where()).toBe("/before"));
  });

  it("a deep link keeps its ?tab= and gets Home underneath", async () => {
    mount(["/before", "/dashboard?tab=sessionbooking"]);
    await waitFor(() => expect(isTabEntry(h.location!.state)).toBe(true));
    expect(where()).toBe("/dashboard?tab=sessionbooking");
    expect(h.db!.activeTab).toBe("sessionbooking");

    back();
    await waitFor(() => expect(h.db!.activeTab).toBe("overview"));
    expect(where()).toBe("/dashboard");
    back();
    await waitFor(() => expect(where()).toBe("/before"));
  });

  it("a plain link from one tab to another still leaves [Home][tab]", async () => {
    mount(["/before", "/dashboard"]);
    act(() => h.db!.setActiveTab("discover"));
    act(() => h.navigate!("/dashboard?tab=assessments"));
    await waitFor(() => expect(isTabEntry(h.location!.state)).toBe(true));
    await waitFor(() => expect(h.db!.activeTab).toBe("assessments"));
    expect(where()).toBe("/dashboard?tab=assessments");

    back();
    await waitFor(() => expect(h.db!.activeTab).toBe("overview"));
    back();
    await waitFor(() => expect(where()).toBe("/before"));
  });
});

describe("back inside a tab", () => {
  let release: (() => void) | null = null;
  afterEach(() => {
    release?.();
    release = null;
  });

  it("a step inside the tab is undone first and the tab entry is put back", async () => {
    mount(["/before", "/dashboard"]);
    act(() => h.db!.setActiveTab("talkmindly"));
    const inner = vi.fn(() => true);
    const unregister = registerInnerBack(inner);

    back();
    await waitFor(() => expect(inner).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(isTabEntry(h.location!.state)).toBe(true));
    expect(where()).toBe("/dashboard?tab=talkmindly");
    expect(h.db!.activeTab).toBe("talkmindly");

    unregister();
    back();
    await waitFor(() => expect(h.db!.activeTab).toBe("overview"));
    back();
    await waitFor(() => expect(where()).toBe("/before"));
  });

  it("while a crisis surface holds the session, back goes Home as before, uninterrupted", async () => {
    mount(["/before", "/dashboard"]);
    act(() => h.db!.setActiveTab("talkmindly"));
    const inner = vi.fn(() => true);
    const unregister = registerInnerBack(inner);
    release = holdSessionEnd();

    back();
    await waitFor(() => expect(h.db!.activeTab).toBe("overview"));
    expect(inner).not.toHaveBeenCalled();
    unregister();
  });

  it("Home from the nav is not mistaken for back", async () => {
    mount(["/before", "/dashboard"]);
    act(() => h.db!.setActiveTab("talkmindly"));
    const inner = vi.fn(() => true);
    const unregister = registerInnerBack(inner);
    act(() => h.db!.setActiveTab("overview"));
    await waitFor(() => expect(h.db!.activeTab).toBe("overview"));
    expect(inner).not.toHaveBeenCalled();
    unregister();
  });

  it("runs the newest handler first and stops at the first that handles it", () => {
    const calls: string[] = [];
    const a = registerInnerBack(() => (calls.push("a"), true));
    const b = registerInnerBack(() => (calls.push("b"), false));
    expect(runInnerBack()).toBe(true);
    expect(calls).toEqual(["b", "a"]);
    a();
    b();
    expect(runInnerBack()).toBe(false);
  });
});

/* -------------------------------------------------------------- quiz back */

const test3 = {
  title: "Demo",
  kind: "profile",
  intro: "Lately...",
  items: [{ q: "One", d: "a" }, { q: "Two", d: "a" }, { q: "Three", d: "a" }],
} as unknown as TestDef;

function quiz(resp: (number | string)[], backLeavesTab = false) {
  const onBackClick = vi.fn();
  render(
    <MemoryRouter>
      <TestView
        focusChrome
        cur={test3}
        qi={resp.length}
        resp={resp}
        total={3}
        progress={0}
        backLeavesTab={backLeavesTab}
        onBackClick={onBackClick}
        onPrevQuestion={() => {}}
        onNextQuestion={() => {}}
        onPickPicture={() => {}}
        onPickPair={() => {}}
        onPickLikert={() => {}}
      />
    </MemoryRouter>,
  );
  return onBackClick;
}

describe("quiz back", () => {
  it("with no answers, back returns to the quiz list", () => {
    const onBackClick = quiz([]);
    let handled = false;
    act(() => {
      handled = runInnerBack();
    });
    expect(handled).toBe(true);
    expect(onBackClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("with an answer, back asks first; back again means Keep going", async () => {
    const onBackClick = quiz([2]);
    act(() => {
      runInnerBack();
    });
    const sheet = await screen.findByRole("dialog");
    expect(sheet).toHaveTextContent("Leave this quiz?");
    expect(sheet).toHaveTextContent("Your answers so far won't be saved.");
    expect(screen.getByRole("button", { name: "Keep going" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Leave" })).toBeInTheDocument();

    act(() => {
      runInnerBack();
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onBackClick).not.toHaveBeenCalled();
  });

  it("Leave on the sheet returns to the list", async () => {
    const onBackClick = quiz([2]);
    act(() => {
      runInnerBack();
    });
    act(() => screen.getByRole("button", { name: "Leave" }).click());
    expect(onBackClick).toHaveBeenCalledTimes(1);
  });

  it("the close button uses the same sheet and copy", async () => {
    quiz([1]);
    act(() => screen.getByRole("button", { name: "Close test" }).click());
    expect(await screen.findByRole("dialog")).toHaveTextContent("Leave this quiz?");
  });

  it("the desktop All tests link asks first too, and leaves at once with no answers", async () => {
    const withAnswer = quiz([1]);
    act(() => screen.getByRole("button", { name: "All tests" }).click());
    expect(await screen.findByRole("dialog")).toHaveTextContent("Leave this quiz?");
    expect(withAnswer).not.toHaveBeenCalled();
    act(() => screen.getByRole("button", { name: "Leave" }).click());
    expect(withAnswer).toHaveBeenCalledTimes(1);
  });

  it("the desktop All tests link with no answers goes straight to the list", () => {
    const onBackClick = quiz([]);
    act(() => screen.getByRole("button", { name: "All tests" }).click());
    expect(onBackClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("the check-in with no answers lets back leave the tab (Home)", () => {
    const onBackClick = quiz([], true);
    let handled = true;
    act(() => {
      handled = runInnerBack();
    });
    expect(handled).toBe(false);
    expect(onBackClick).not.toHaveBeenCalled();
  });
});
