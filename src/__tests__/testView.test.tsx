import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TestView, ANSWER_ADVANCE_MS } from "../components/discover/TestView";
import type { TestDef } from "../components/discover/types";

const test3 = {
  title: "Demo",
  kind: "profile",
  intro: "Lately...",
  items: [{ q: "One", d: "a" }, { q: "Two", d: "a" }, { q: "Three", d: "a" }],
} as unknown as TestDef;

function setup(qi: number, resp: (number | string)[] = []) {
  const props = {
    cur: test3,
    qi,
    resp,
    total: 3,
    progress: 0,
    focusChrome: true,
    onBackClick: vi.fn(),
    onPrevQuestion: vi.fn(),
    onNextQuestion: vi.fn(),
    onPickPicture: vi.fn(),
    onPickPair: vi.fn(),
    onPickLikert: vi.fn(),
  };
  render(
    <MemoryRouter>
      <TestView {...props} />
    </MemoryRouter>,
  );
  return props;
}

describe("TestView", () => {
  afterEach(() => vi.useRealTimers());

  it("records a Likert answer and moves on after a short pause", () => {
    vi.useFakeTimers();
    const p = setup(0);
    fireEvent.click(screen.getByRole("button", { name: "Agree" }));
    expect(p.onPickLikert).toHaveBeenCalledWith(4);
    expect(p.onNextQuestion).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(ANSWER_ADVANCE_MS));
    expect(p.onNextQuestion).toHaveBeenCalledTimes(1);
  });

  it("does not advance if the student goes Back first", () => {
    vi.useFakeTimers();
    const p = setup(1, [3, undefined as unknown as number]);
    fireEvent.click(screen.getByRole("button", { name: "Agree" }));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    act(() => void vi.advanceTimersByTime(ANSWER_ADVANCE_MS * 2));
    expect(p.onPrevQuestion).toHaveBeenCalled();
    expect(p.onNextQuestion).not.toHaveBeenCalled();
  });

  it("ends on an explicit See results button instead of submitting by itself", () => {
    vi.useFakeTimers();
    const p = setup(2, [3, 3, 5]);
    act(() => void vi.advanceTimersByTime(ANSWER_ADVANCE_MS * 2));
    expect(p.onNextQuestion).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "See results" }));
    expect(p.onNextQuestion).toHaveBeenCalledTimes(1);
  });

  it("the last answer alone does not submit", () => {
    vi.useFakeTimers();
    const p = setup(2, [3, 3]);
    fireEvent.click(screen.getByRole("button", { name: "Agree" }));
    act(() => void vi.advanceTimersByTime(ANSWER_ADVANCE_MS * 2));
    expect(p.onNextQuestion).not.toHaveBeenCalled();
  });

  it("closing asks first once there are answers, and has a Help link", () => {
    const p = setup(1, [4]);
    expect(screen.getByRole("link", { name: /Help/ }).getAttribute("href")).toBe("/crisis");
    fireEvent.click(screen.getByRole("button", { name: "Close test" }));
    expect(p.onBackClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(p.onBackClick).toHaveBeenCalledTimes(1);
  });

  it("closing with no answers leaves straight away", () => {
    const p = setup(0);
    fireEvent.click(screen.getByRole("button", { name: "Close test" }));
    expect(p.onBackClick).toHaveBeenCalledTimes(1);
  });
});
