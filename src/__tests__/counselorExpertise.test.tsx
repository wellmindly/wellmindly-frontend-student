import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { expertiseLabels, splitExpertise } from "../lib/expertise";
import { CoachingSection } from "../components/landing/sections/CoachingSection";
import { CounselorBioModal } from "../components/booking/CounselorBioModal";
import type { Counselor } from "../components/booking/types";
import type { CoachItem } from "../components/landing/sections/types";

vi.mock("../services/api", () => ({
  default: { post: vi.fn(), get: vi.fn() },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));
vi.mock("../lib/analytics", () => ({ trackEvent: vi.fn() }));

const FIVE = [
  { key: "academic_stress", label: "Academic stress" },
  { key: "exam_anxiety", label: "Exam anxiety" },
  { key: "anxiety", label: "Anxiety" },
  { key: "sleep", label: "Sleep" },
  { key: "self_harm", label: "Self-harm & suicidal thoughts" },
];

const coach = (over: Partial<CoachItem> = {}): CoachItem => ({
  id: "c1", name: "Asha Rao", role: "Counselor", init: "AR", specs: [], rating: null, totalReviews: 0, ...over,
});
const counselor = (over: Partial<Counselor> = {}): Counselor => ({
  id: "c1", userId: "u1", name: "Asha Rao", credentials: "MA", specializations: [], bio: "Bio",
  avatarUrl: "", averageRating: null, totalReviews: 0, ...over,
});

describe("expertiseLabels", () => {
  it("reads expertise labels first, in the counselor's order", () => {
    expect(expertiseLabels({ expertise: FIVE, specializations: ["Old text"] })).toEqual(FIVE.map((e) => e.label));
  });
  it("falls back to specializations, then specs", () => {
    expect(expertiseLabels({ specializations: ["Anxiety", "Sleep"] })).toEqual(["Anxiety", "Sleep"]);
    expect(expertiseLabels({ expertise: [], specializations: ["Sleep"] })).toEqual(["Sleep"]);
    expect(expertiseLabels({ specs: ["Burnout"] })).toEqual(["Burnout"]);
    expect(expertiseLabels({})).toEqual([]);
    expect(expertiseLabels(null)).toEqual([]);
  });
  it("drops blanks, repeats and malformed entries", () => {
    expect(
      expertiseLabels({ expertise: [{ key: "a", label: " Anxiety " }, { key: "b", label: "" }, null, { key: "c" }, { key: "a2", label: "Anxiety" }] }),
    ).toEqual(["Anxiety"]);
    expect(expertiseLabels({ specializations: ["Sleep", 3, "", "Sleep"] })).toEqual(["Sleep"]);
  });
  it("splits into shown and more", () => {
    expect(splitExpertise(["a", "b", "c", "d", "e"], 3)).toEqual({ shown: ["a", "b", "c"], more: 2 });
    expect(splitExpertise(["a"], 3)).toEqual({ shown: ["a"], more: 0 });
  });
});

describe("landing counselor card", () => {
  it("shows the first 3 expertise labels and +N more, all the same chip height", () => {
    render(<CoachingSection coaches={[coach({ expertise: FIVE, specs: ["Academic stress", "Exam anxiety", "Anxiety"] })]} onSelectCoach={() => {}} />);
    const list = screen.getByRole("list", { name: "Areas of expertise" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Academic stress", "Exam anxiety", "Anxiety", "+2 more areas"]);
    for (const li of items) expect(li).toHaveClass("h-6", "leading-6", "truncate");
    expect(screen.queryByText("Sleep")).not.toBeInTheDocument();
  });
  it("uses specializations when the server sends no expertise", () => {
    render(<CoachingSection coaches={[coach({ specializations: ["Anxiety", "Sleep", "Grief & loss", "Trauma"], specs: ["Anxiety", "Sleep", "Grief & loss"] })]} onSelectCoach={() => {}} />);
    const items = within(screen.getByRole("list", { name: "Areas of expertise" })).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Anxiety", "Sleep", "Grief & loss", "+1 more area"]);
  });
  it("uses specs from an older server, with no +N chip", () => {
    render(<CoachingSection coaches={[coach({ specs: ["Anxiety", "Sleep"] })]} onSelectCoach={() => {}} />);
    const items = within(screen.getByRole("list", { name: "Areas of expertise" })).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Anxiety", "Sleep"]);
  });
  it("shows no chip row when there is nothing to show", () => {
    render(<CoachingSection coaches={[coach()]} onSelectCoach={() => {}} />);
    expect(screen.queryByRole("list", { name: "Areas of expertise" })).not.toBeInTheDocument();
  });
});

describe("bio sheet", () => {
  it("shows every expertise label, with no +N chip", () => {
    render(<CounselorBioModal counselor={counselor({ expertise: FIVE, specializations: FIVE.map((e) => e.label) })} selected={false} onClose={() => {}} onSelect={() => {}} />);
    const heading = screen.getByRole("heading", { name: "Areas of expertise" });
    const items = within(heading.closest("section")!).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(FIVE.map((e) => e.label));
    expect(screen.queryByText(/more/)).not.toBeInTheDocument();
  });
  it("falls back to specializations", () => {
    render(<CounselorBioModal counselor={counselor({ specializations: ["Anxiety"] })} selected={false} onClose={() => {}} onSelect={() => {}} />);
    expect(screen.getByRole("heading", { name: "Areas of expertise" })).toBeInTheDocument();
    expect(screen.getByText("Anxiety")).toBeInTheDocument();
  });
  it("leaves the section out when there are no areas", () => {
    render(<CounselorBioModal counselor={counselor()} selected={false} onClose={() => {}} onSelect={() => {}} />);
    expect(screen.queryByRole("heading", { name: "Areas of expertise" })).not.toBeInTheDocument();
  });
});
