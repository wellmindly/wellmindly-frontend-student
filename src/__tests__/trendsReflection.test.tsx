import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { OverviewTab } from "../components/dashboard/OverviewTab";
import { moodByRating } from "../lib/mood";

const noop = () => {};

function setup() {
  Element.prototype.scrollIntoView = vi.fn();
  const onRequestCheckin = vi.fn();
  const props = {
    greeting: "Hi", firstName: "A", resultsData: null,
    onDailyCheckin: noop, onRequestCheckin, onViewAssessments: noop,
    onStartScreening: noop, onBookSession: noop,
  };
  const ui = (dailyMood: number | null) => (
    <MemoryRouter><OverviewTab {...props} dailyMood={dailyMood} /></MemoryRouter>
  );
  const view = render(ui(null));
  fireEvent.click(screen.getByRole("button", { name: /see trends/i }));
  fireEvent.click(screen.getByRole("button", { name: /check in for today|Today, .*no check-in yet/i }));
  expect(onRequestCheckin).toHaveBeenCalled();
  expect(screen.queryByLabelText("Today's reflection")).toBeNull();
  return { view, ui };
}

describe("reflection after a pick from the trends popup", () => {
  it.each([1, 5])("mood %i: same reflection under the trends grid", (rating) => {
    const { view, ui } = setup();
    view.rerender(ui(rating));
    const region = screen.getByLabelText("Today's reflection");
    expect(within(region).getByText(moodByRating(rating).affirmation.message)).toBeInTheDocument();
    const link = within(region).queryByRole("link", { name: "See helplines" });
    if (rating === 1) expect(link).toHaveAttribute("href", "/crisis");
    else expect(link).toBeNull();
  });
});
