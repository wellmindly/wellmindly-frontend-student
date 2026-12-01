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

import { useState } from "react";
import { isComplete } from "../components/discover/TestView";

/** Same wiring as DiscoverTab: the parent owns qi / resp and TestView drives it. */
function Harness({ onFinish }: { onFinish: (r: (number | string)[]) => void }) {
  const [qi, setQi] = useState(0);
  const [resp, setResp] = useState<(number | string)[]>([]);
  return (
    <MemoryRouter>
      <output data-testid="qi">{qi}</output>
      <TestView
        cur={test3}
        qi={qi}
        resp={resp}
        total={3}
        progress={0}
        onBackClick={() => {}}
        onPrevQuestion={() => setQi((q) => Math.max(0, q - 1))}
        onNextQuestion={() => {
          if (qi < 2) setQi(qi + 1);
          else if (isComplete(3, resp)) onFinish(resp);
        }}
        onPickPicture={() => {}}
        onPickPair={() => {}}
        onPickLikert={(v) => {
          const next = [...resp];
          next[qi] = v;
          setResp(next);
        }}
      />
    </MemoryRouter>
  );
}

describe("TestView double taps", () => {
  afterEach(() => vi.useRealTimers());

  it("a second tap while the answered question is fading out never skips a question", () => {
    vi.useFakeTimers();
    const onFinish = vi.fn();
    render(<Harness onFinish={onFinish} />);
    const q1Agree = screen.getByRole("button", { name: "Agree" }); // Q1's own button
    fireEvent.click(q1Agree);
    act(() => void vi.advanceTimersByTime(ANSWER_ADVANCE_MS)); // now on Q2, Q1 may still be mounted
    fireEvent.click(q1Agree); // tap lands on the exiting Q1 (stale handlers)
    act(() => void vi.advanceTimersByTime(ANSWER_ADVANCE_MS * 3));
    expect(screen.getByTestId("qi").textContent).toBe("1"); // Q2, not Q3
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("never finishes with a gap in the answers", () => {
    expect(isComplete(3, [4, undefined as unknown as number, 3])).toBe(false);
    expect(isComplete(3, [4, 3])).toBe(false);
    expect(isComplete(3, [4, 3, 1])).toBe(true);
  });
});
