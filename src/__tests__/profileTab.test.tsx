import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

// Profile now loads notification settings: never let a test reach a real API.
vi.mock("../services/api", () => ({
  default: {
    get: vi.fn(() => Promise.resolve({ data: { preferences: null } })),
    patch: vi.fn(),
  },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));

import { ToastProvider } from "../components/ui";
import { ProfileTab } from "../components/dashboard/ProfileTab";
import { DashboardAccountContext } from "../components/dashboard/AccountContext";
import { TAB_LABELS } from "../components/dashboard/navLabels";
import { normalizeTab } from "../hooks/useDashboard";

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
);

function setup() {
  const onOpenResults = vi.fn();
  const onSignOut = vi.fn();
  const requestDeleteAccount = vi.fn();
  render(
    <DashboardAccountContext.Provider value={{ requestDeleteAccount }}>
      <ProfileTab firstName="Alice" lastName="Johnson" email="alice@wellmindly.com" initials="AJ" onOpenResults={onOpenResults} onSignOut={onSignOut} />
    </DashboardAccountContext.Provider>,
    { wrapper },
  );
  return { onOpenResults, onSignOut, requestDeleteAccount };
}

describe("Profile", () => {
  beforeEach(() => localStorage.clear());

  it("shows name and email and wires results, sign out and delete", () => {
    const a = setup();
    expect(screen.getByText("Alice Johnson")).toBeInTheDocument();
    expect(screen.getByText("alice@wellmindly.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /My results/ }));
    fireEvent.click(screen.getByRole("button", { name: /Sign out/ }));
    fireEvent.click(screen.getByRole("button", { name: /Delete account and data/ }));
    expect(a.onOpenResults).toHaveBeenCalled();
    expect(a.onSignOut).toHaveBeenCalled();
    expect(a.requestDeleteAccount).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: /Privacy policy/ })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: /Terms/ })).toHaveAttribute("href", "/terms");
  });

  it("WriteMindly: Turn off clears the stored consent; no button when it was never given", () => {
    localStorage.setItem("writemindlyAiConsent.v1", "granted");
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Turn off" }));
    expect(localStorage.getItem("writemindlyAiConsent.v1")).toBeNull();
    expect(screen.queryByRole("button", { name: "Turn off" })).not.toBeInTheDocument();
  });

  it("analytics row opens the existing consent preferences", () => {
    const heard = vi.fn();
    window.addEventListener("wellmindly_open_consent_preferences", heard);
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(heard).toHaveBeenCalled();
    window.removeEventListener("wellmindly_open_consent_preferences", heard);
  });
});

describe("navigation names", () => {
  it("uses the bottom-bar names everywhere and knows the profile tab", () => {
    expect(TAB_LABELS).toMatchObject({
      overview: "Home", discover: "Quizzes", writemindly: "Write", talkmindly: "Talk", checkin: "Two-week check-in", sessionbooking: "Sessions",
    });
    expect(normalizeTab("profile")).toBe("profile");
  });
});
