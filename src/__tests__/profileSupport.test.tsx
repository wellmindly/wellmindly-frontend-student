import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(() => Promise.resolve({ data: { preferences: null } })), patch: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));

import { ToastProvider } from "../components/ui";
import { ProfileTab } from "../components/dashboard/ProfileTab";
import { DashboardAccountContext } from "../components/dashboard/AccountContext";
import { SUPPORT_EMAIL } from "../lib/support";
import legalSrc from "../pages/legal/legalContent.ts?raw";

// Every source file, as text, so no placeholder can point at a real-looking account.
const sources = import.meta.glob("../**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("Contact support in Profile", () => {
  it("is a mailto row to the support inbox the legal pages list", () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <DashboardAccountContext.Provider value={{ requestDeleteAccount: vi.fn() }}>
            <ProfileTab firstName="Casey" lastName="Student" email="casey@example.test" initials="CS" onOpenResults={vi.fn()} onSignOut={vi.fn()} />
          </DashboardAccountContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );
    const row = screen.getByRole("link", { name: /Contact support/ });
    expect(row).toHaveAttribute("href", "mailto:Info@wellmindly.com");
    expect(row).toHaveTextContent("Info@wellmindly.com");
    // The same address as the Privacy Policy and Terms.
    expect(legalSrc).toContain(SUPPORT_EMAIL);
    // The shared row style keeps it at least 44 px tall (min-h-14 is 56 px).
    expect(row.className).toMatch(/\bmin-h-14\b/);
  });
});

describe("placeholders", () => {
  it("no input placeholder shows a wellmindly.com address (the seeded demo accounts use that domain)", () => {
    const offenders = Object.entries(sources)
      .filter(([path]) => !path.includes("__tests__"))
      .flatMap(([path, text]) =>
        [...text.matchAll(/placeholder=["'{`][^"'`}]*@wellmindly\.com/gi)].map((m) => `${path}: ${m[0]}`),
      );
    expect(offenders).toEqual([]);
  });

  it("the delete-account page asks for a college address", () => {
    expect(sources["../pages/DeleteAccountPage.tsx"]).toContain('placeholder="you@yourcollege.edu"');
  });
});
