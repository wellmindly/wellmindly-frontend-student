import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom";
import shareCardSrc from "../lib/shareCard.ts?raw";
import { ResultView } from "../components/discover/ResultView";
import { NextSteps } from "../components/discover/NextSteps";
import { ProfileTab } from "../components/dashboard/ProfileTab";
import { DashboardAccountContext } from "../components/dashboard/AccountContext";
import { ToastProvider } from "../components/ui";
import { ResourcesPage } from "../pages/ResourcesPage";
import { LEARN_LINKS, FAQS, STATS, HELP_LADDER, SIGNS } from "../pages/resources/content";
import { PAGE_META } from "../lib/pageMeta";
import { TESTS } from "../components/discover/types";
import { sinceLast } from "../components/discover/sinceLast";

vi.mock("../services/api", () => ({
  default: {
    post: (url: string) => (url.endsWith("/insight") ? Promise.resolve({ data: { available: false } }) : Promise.resolve({ data: {} })),
    get: vi.fn(),
  },
  apiErrorMessage: vi.fn(),
}));
vi.mock("../lib/analytics", async (orig) => ({ ...(await orig<typeof import("../lib/analytics")>()), trackEvent: vi.fn() }));
vi.mock("../context/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false, user: null }) }));

const names = [...new Set(TESTS.strengths.items!.map((i) => i.d))];
const sc = (top: string[], v = 100, rest = 25) => Object.fromEntries(names.map((n) => [n, top.includes(n) ? v : rest]));

describe("since last time", () => {
  it("says nothing without an earlier result", () => {
    expect(sinceLast("strengths", { scores: sc(["Hope"]) }, null)).toEqual([]);
  });
  it("reports a changed top five and the biggest moves, neutrally", () => {
    const prev = sc(names.slice(0, 5));
    const cur = sc([...names.slice(0, 4), names[7]]);
    const notes = sinceLast("strengths", { scores: cur }, { scores: prev });
    expect(notes[0]).toBe(`New in your top five: ${names[7]}. Moved out: ${names[4]}.`);
    expect(notes.join(" ")).toMatch(/went up since last time/);
    expect(notes.join(" ")).toMatch(/went down since last time/);
    expect(notes.join(" ")).not.toMatch(/worse|better|improv/i);
  });
  it("says when the top is the same, and uses stored top values for old values rows", () => {
    expect(sinceLast("strengths", { scores: sc(names.slice(0, 5)) }, { scores: sc(names.slice(0, 5)) })[0]).toBe("Your top five is the same as last time.");
    expect(sinceLast("values", { top: ["Freedom", "Growth"] }, { top: ["Freedom", "Security"] })[0]).toBe(
      "New in your top two values: Growth. Moved out: Security.",
    );
  });
  it("a tie at the cut never shows up as new or moved out", () => {
    // Last time: Hope clear first, then Curiosity and Humour tied for 2nd.
    const prev = Object.fromEntries(names.map((n) => [n, n === "Hope" ? 100 : n === "Curiosity" || n === "Humour" ? 75 : 25]));
    // This time: same scores, but the tied pair was answered in the other order.
    const cur = { ...Object.fromEntries(Object.keys(prev).reverse().map((k) => [k, prev[k]])) };
    const notes = sinceLast("values", { scores: cur }, { scores: prev });
    expect(notes.join(" ")).not.toMatch(/New in your|Moved out/);
    // A real change next to a tie is still reported.
    const moved = { ...prev, Hope: 25, Kindness: 100 };
    expect(sinceLast("values", { scores: moved }, { scores: prev })[0]).toBe("New in your top two values: Kindness. Moved out: Hope.");
  });
  it("mood compares the picked label", () => {
    expect(sinceLast("picture", { label: "Bright" }, { label: "Tangled" })).toEqual(["Last time you picked tangled."]);
  });
});

describe("result view: since last time", () => {
  it("shows the note from the previous result of the same quiz", () => {
    const timeline = [
      { id: "old", date: "2026-11-01T10:00:00Z", quizTitle: "Signature strengths", score: 100, answers: { scores: sc(names.slice(0, 5)) } },
      { id: "new", date: "2026-12-01T10:00:00Z", quizTitle: "Signature strengths", score: 100, answers: { scores: sc(names.slice(3, 8)) } },
    ];
    render(
      <MemoryRouter>
        <ResultView
          cur={TESTS.strengths}
          data={{ resultId: "new", kind: "strengths", top: names.slice(3, 8), scores: sc(names.slice(3, 8)) }}
          resultsData={{ timeline }}
          accent="red" cardRef={{ current: null }} onRetake={() => {}} goTo={() => {}}
        />
      </MemoryRouter>,
    );
    const btn = screen.getByRole("button", { name: "Since last time" });
    expect(btn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/New in your top five/)).toBeInTheDocument();
  });
});

describe("resources links", () => {
  it("next step links to the resource hub, and to Get help on a support-first result", () => {
    const { rerender } = render(<MemoryRouter><NextSteps supportFirst={false} onOpen={() => {}} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Student resources" })).toHaveAttribute("href", "/resources");
    rerender(<MemoryRouter><NextSteps supportFirst onOpen={() => {}} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /Student resources: get help/ })).toHaveAttribute("href", "/resources#res-help");
  });
  it("profile has a Help group with resources and helplines", () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <DashboardAccountContext.Provider value={{ requestDeleteAccount: () => {} }}>
            <ProfileTab firstName="A" lastName="B" email="a@b.c" initials="AB" onOpenResults={() => {}} onSignOut={() => {}} />
          </DashboardAccountContext.Provider>
        </ToastProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /Student resources/ })).toHaveAttribute("href", "/resources");
    expect(screen.getByRole("link", { name: /Helplines/ })).toHaveAttribute("href", "/crisis");
  });
});

describe("/resources content", () => {
  const all = JSON.stringify({ LEARN_LINKS, FAQS, STATS, HELP_LADDER, SIGNS });
  it("uses counselor, not coach, and has no 'No labels' claim", () => {
    expect(all).not.toMatch(/coach/i);
    expect(all).not.toMatch(/No labels/);
  });
  it("points at the current Student Minds and Curtin addresses", () => {
    const hrefs = LEARN_LINKS.map((l: { href: string }) => l.href);
    expect(hrefs).toContain("https://www.studentminds.org.uk/get-support/");
    expect(hrefs).toContain("https://www.curtin.edu.au/news/podcasts/self-injury-recovery/");
    expect(hrefs.join(" ")).not.toMatch(/studentspace|news\.curtin/);
  });
  it("has its own title and description", () => {
    expect(PAGE_META.resources.title).toMatch(/resource hub/i);
    expect(PAGE_META.resources.description!.length).toBeGreaterThan(80);
  });
  it("renders a jump nav that stays under the header and says counselor", () => {
    render(<MemoryRouter><ResourcesPage /></MemoryRouter>);
    const nav = screen.getByRole("navigation", { name: "On this page" });
    expect(nav.parentElement!.parentElement!.className).toMatch(/sticky/);
    // Section headings clear the measured header block plus the jump bar.
    expect(document.querySelector("section#res-help")!.className).toContain("scroll-mt-[var(--res-offset");
    expect((document.querySelector(".min-h-screen") as HTMLElement).style.getPropertyValue("--res-offset")).toMatch(/px$/);
    expect(screen.getAllByText(/counselor/i).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/\bcoach/i);
  });
});

// vitest does not load CSS, so read the token file straight from disk.
const nodeFs = (globalThis as unknown as { process: { getBuiltinModule(n: string): { readFileSync(p: string, e: string): string } } }).process.getBuiltinModule("node:fs");
const indexCss = nodeFs.readFileSync("src/index.css", "utf8");

/* WCAG contrast of white text on the share-card gradients, from the real tokens. */
function tokens(): Record<string, string> {
  return Object.fromEntries([...indexCss.matchAll(/--color-([a-z]+-\d+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
}
function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const ratio = (bg: string) => 1.05 / (lum(bg) + 0.05);

describe("share card contrast", () => {
  const t = tokens();
  it("white text is at least 4.5:1 on both ends of every result-card gradient", () => {
    // Every test, not only the shareable ones: the on-page card draws small
    // white text on each (Wellbeing check-in teal, Mood snapshot rose, ...).
    for (const id of Object.keys(TESTS)) {
      const def = TESTS[id];
      for (const v of [def.accent, def.accentTo]) {
        const key = /--color-([a-z]+-\d+)/.exec(v)![1];
        expect(ratio(t[key]), `${id} ${key}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("the picture draws its text in solid white", () => {
    expect(shareCardSrc).not.toMatch(/rgba\(255, 255, 255, 0\.(8|85)\)/);
  });
});
