import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn(), openConsentPreferences: vi.fn() }));

import api from "../services/api";
import { AuthProvider } from "../context/AuthContext";
import { ToastProvider } from "../components/ui";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { DeleteAccountPage } from "../pages/DeleteAccountPage";

const get = api.get as unknown as ReturnType<typeof vi.fn>;

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <AuthProvider>
      <ToastProvider>{children}</ToastProvider>
    </AuthProvider>
  </MemoryRouter>
);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});

describe("delete copy matches what the server does", () => {
  it("the note delete confirmation does not promise a permanent delete (flagged notes are kept 90 days)", async () => {
    get.mockImplementation((url: string) => {
      if (url === "/talk/profile")
        return Promise.resolve({ data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true } });
      if (url === "/talk/rooms") return Promise.resolve({ data: [{ id: "r1", name: "Exam stress", description: "" }] });
      if (url.startsWith("/talk/me/activity")) return Promise.resolve({ data: { items: [] } });
      if (url.includes("/notes"))
        return Promise.resolve({
          data: [
            {
              id: "n1", isMine: true, nickname: "Calm Fox", avatar: "fox", content: "Mine", status: "APPROVED",
              moderationReason: null, meTooCount: 0, createdAt: new Date().toISOString(), replies: [], reactions: [],
            },
          ],
        });
      return Promise.resolve({ data: [] });
    });
    render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Exam stress"));
    fireEvent.click(await screen.findByRole("button", { name: "Delete your note" }));
    expect(
      await screen.findByText(
        "Delete this note? It will be removed from TalkMindly. If it was flagged for safety, our safety team can still see it for up to 90 days, then it is removed.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/permanently delete this note/i)).toBeNull();
  });

  it("the delete-account page gives the same 7-day backup window as the privacy policy", () => {
    render(<DeleteAccountPage />, { wrapper });
    expect(screen.getByText(/expire and overwrite automatically within 7 days/)).toBeInTheDocument();
    expect(screen.queryByText(/within 30 days/)).toBeNull();
  });

  it("the delete-account page names no app store (it is linked from both listings)", () => {
    const { container } = render(<DeleteAccountPage />, { wrapper });
    expect(container.textContent).not.toMatch(/Google Play|Play Store|App Store|Apple/i);
    expect(screen.getByText(/Here is what we permanently delete when you delete your account/)).toBeInTheDocument();
  });
});
