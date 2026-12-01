import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { TodayCard } from "../components/dashboard/overview/TodayCard";
import { MOODS } from "../lib/mood";

const noop = () => {};

describe("TodayCard reflection", () => {
  it.each(MOODS.map((m) => [m.rating, m.affirmation.message] as const))(
    "shows the reflection inline for mood %i",
    (rating, message) => {
      render(
        <MemoryRouter>
          <TodayCard dailyMood={rating} onDailyCheckin={noop} />
        </MemoryRouter>,
      );
      expect(screen.getByText(message)).toBeInTheDocument();
    },
  );

  it("links to support for moods 1 and 2 only", () => {
    for (const rating of [1, 2, 3, 4, 5]) {
      const { unmount } = render(
        <MemoryRouter>
          <TodayCard dailyMood={rating} onDailyCheckin={noop} />
        </MemoryRouter>,
      );
      const link = screen.queryByRole("link", { name: "Talk to someone now" });
      if (rating <= 2) expect(link).toHaveAttribute("href", "/crisis");
      else expect(link).toBeNull();
      unmount();
    }
  });
});
