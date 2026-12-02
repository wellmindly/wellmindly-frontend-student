import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, fallback: string) => fallback,
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { forgetRoom, recallRoom } from "../components/talk/roomMemory";

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
);
const rooms = [
  { id: "r1", name: "Exam stress", description: "Late nights and deadlines" },
  { id: "r2", name: "Homesick", description: "Missing home" },
];

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  get.mockImplementation((url: string) => {
    if (url === "/talk/profile")
      return Promise.resolve({ data: { talkNickname: "Calm Fox", talkAvatar: "fox", talkBio: null, talkTermsAccepted: true } });
    if (url === "/talk/rooms") return Promise.resolve({ data: rooms });
    return Promise.resolve({ data: [] });
  });
});

describe("TalkMindly remembers the open room", () => {
  it("returns to the same room after the tab is left and reopened", async () => {
    const first = render(<TalkMindlyTab />, { wrapper });
    fireEvent.click(await screen.findByText("Homesick"));
    expect(recallRoom()).toBe("r2");
    await screen.findByRole("button", { name: /back to rooms|rooms/i });
    first.unmount();

    render(<TalkMindlyTab />, { wrapper });
    expect(await screen.findByRole("button", { name: /back to rooms|rooms/i })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(expect.stringContaining("/talk/rooms/r2/notes"));
  });

  it("forgets a room that no longer exists and shows the list", async () => {
    sessionStorage.setItem("talkmindlyRoom.v1", "gone");
    render(<TalkMindlyTab />, { wrapper });
    expect(await screen.findByText("Exam stress")).toBeInTheDocument();
    expect(recallRoom()).toBeNull();
  });

  it("forgetRoom clears it", () => {
    sessionStorage.setItem("talkmindlyRoom.v1", "r1");
    forgetRoom();
    expect(recallRoom()).toBeNull();
  });
});
