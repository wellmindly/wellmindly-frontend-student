import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, renderHook, act, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  apiErrorMessage: (_e: unknown, f: string) => f,
}));
vi.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", firstName: "Alice", email: "a@x.io" }, logout: vi.fn() }),
}));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { TodayCard } from "../components/dashboard/overview/TodayCard";
import { WeekStrip } from "../components/dashboard/overview/WeekStrip";
import { MoodMosaic } from "../components/dashboard/overview/MoodMosaic";
import { WellbeingChart } from "../components/dashboard/WellbeingChart";
import { OverviewTab } from "../components/dashboard/OverviewTab";
import { AssessmentsTab } from "../components/dashboard/AssessmentsTab";
import { TalkNoteBoard } from "../components/talk/TalkNoteBoard";
import { TalkRoomList } from "../components/talk/TalkRoomList";
import { useDashboard } from "../hooks/useDashboard";
import { TalkMindlyTab } from "../components/dashboard/TalkMindlyTab";
import { TESTS, loadAll } from "../components/discover/types";

const noop = () => {};

describe("TodayCard load states", () => {
  it("loading: skeleton, no picker, not mistaken for 'not checked in'", () => {
    render(<TodayCard dailyMood={null} onDailyCheckin={noop} status="loading" />);
    expect(screen.queryByText("How are you feeling?")).not.toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
  });
  it("error: calm message with Retry, no picker", () => {
    const retry = vi.fn();
    render(<TodayCard dailyMood={null} onDailyCheckin={noop} status="error" onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't load today's mood/i);
    expect(screen.queryByText("How are you feeling?")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });
  it("empty (ready, not checked in): the picker", () => {
    render(<TodayCard dailyMood={null} onDailyCheckin={noop} status="ready" />);
    expect(screen.getByText("How are you feeling?")).toBeInTheDocument();
  });
});

describe("WeekStrip load states", () => {
  const props = { historicalCheckins: [], open: false, onToggle: noop, controlsId: "x" };
  it("loading", () => {
    render(<WeekStrip {...props} status="loading" />);
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText("See trends")).not.toBeInTheDocument();
  });
  it("error", () => {
    const retry = vi.fn();
    render(<WeekStrip {...props} status="error" onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't load your week/i);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });
  it("empty: empty strip, trends still reachable", () => {
    render(<WeekStrip {...props} status="ready" />);
    expect(screen.getByText("See trends")).toBeInTheDocument();
  });
});

describe("MoodMosaic load states", () => {
  it("loading", () => {
    render(<MoodMosaic historicalCheckins={[]} onRequestCheckin={noop} status="loading" />);
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText(/fill in here/i)).not.toBeInTheDocument();
  });
  it("error never shows the empty copy", () => {
    render(<MoodMosaic historicalCheckins={[]} onRequestCheckin={noop} status="error" onRetry={noop} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/fill in here/i)).not.toBeInTheDocument();
  });
  it("empty", () => {
    render(<MoodMosaic historicalCheckins={[]} onRequestCheckin={noop} />);
    expect(screen.getByText(/fill in here/i)).toBeInTheDocument();
  });
});

describe("WellbeingChart load states", () => {
  it("loading", () => {
    render(<WellbeingChart timeline={undefined} onViewDetails={noop} status="loading" />);
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText("Nothing to plot yet")).not.toBeInTheDocument();
  });
  it("error never says 'Nothing to plot yet'", () => {
    const retry = vi.fn();
    render(<WellbeingChart timeline={undefined} onViewDetails={noop} status="error" onRetry={retry} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("Nothing to plot yet")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });
  it("empty", () => {
    render(<WellbeingChart timeline={[]} onViewDetails={noop} />);
    expect(screen.getByText("Nothing to plot yet")).toBeInTheDocument();
  });
});

describe("OverviewTab with failed requests", () => {
  Element.prototype.scrollIntoView = vi.fn();
  const base = {
    greeting: "Good morning", firstName: "Alice", dailyMood: null, resultsData: null,
    onDailyCheckin: noop, onRequestCheckin: noop, onViewAssessments: noop,
    onStartScreening: noop, onBookSession: noop,
  };
  it("API down: error states and Retry, no suggestion, no empty copy", () => {
    const retry = vi.fn();
    render(
      <OverviewTab {...base} moodStatus="error" checkinsStatus="error" resultsStatus="error" onRetry={retry} />,
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(/take the 2-minute check-in/i)).not.toBeInTheDocument();
    expect(screen.queryByText("How are you feeling?")).not.toBeInTheDocument();
    expect(screen.queryByText(/no wellbeing snapshot/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /try again/i })[0]);
    expect(retry).toHaveBeenCalled();
  });
  it("loading: skeletons only", () => {
    render(<OverviewTab {...base} moodStatus="loading" checkinsStatus="loading" resultsStatus="loading" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("How are you feeling?")).not.toBeInTheDocument();
  });
});

describe("AssessmentsTab (My results) load states", () => {
  const props = {
    resultsData: null, setSelectedReport: noop, historyPage: 1, setHistoryPage: noop,
    onExploreDiscover: noop, onStartScreening: noop,
  };
  it("loading", () => {
    render(<AssessmentsTab {...props} resultsStatus="loading" />);
    expect(document.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText("No check-ins yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Nothing here yet")).not.toBeInTheDocument();
  });
  it("error: Retry, never 'No check-ins yet'", () => {
    const retry = vi.fn();
    render(<AssessmentsTab {...props} resultsStatus="error" onRetry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't load your results/i);
    expect(screen.queryByText("No check-ins yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Nothing here yet")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });
  it("empty", () => {
    render(<AssessmentsTab {...props} resultsStatus="ready" />);
    expect(screen.getByText("No check-ins yet")).toBeInTheDocument();
    // No empty History card next to the empty state, and one way in, not two.
    expect(screen.queryByText("History")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /wellbeing check-in/i })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Start the check-in" })).not.toBeInTheDocument();
    // The question count comes from the quiz definition.
    expect(screen.getByText(/five-question wellbeing check-in/)).toBeInTheDocument();
  });
});

describe("TalkMindly lists", () => {
  const room = { id: "r1", name: "Exams" } as never;
  const board = {
    selectedRoom: room, onBackToRooms: noop, sortOrder: "recent" as const, setSortOrder: noop,
    notes: [], onReact: noop, onSelectNote: noop, onOpenDropNote: noop,
    onRequestReportNote: noop, onRequestDeleteNote: noop, onRequestHideAuthorOfNote: noop,
  };
  it("notes loading", () => {
    render(<TalkNoteBoard {...board} loadingNotes={true} />);
    expect(screen.queryByText("Quiet in here right now")).not.toBeInTheDocument();
  });
  it("notes error has Retry and is not the empty state", () => {
    const retry = vi.fn();
    render(<TalkNoteBoard {...board} loadingNotes={false} notesError onRetryNotes={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't load the notes/i);
    expect(screen.queryByText("Quiet in here right now")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });
  it("notes empty", () => {
    render(<TalkNoteBoard {...board} loadingNotes={false} />);
    expect(screen.getByText("Quiet in here right now")).toBeInTheDocument();
  });
  const list = { profile: { talkNickname: "Fox", talkAvatar: "fox" } as never, onSelectRoom: noop, onRetryRooms: noop };
  it("rooms: loading, error, empty", () => {
    const { rerender } = render(<TalkRoomList {...list} rooms={[]} loadingRooms roomsError={false} />);
    expect(screen.queryByText("No rooms are open yet")).not.toBeInTheDocument();
    rerender(<TalkRoomList {...list} rooms={[]} loadingRooms={false} roomsError />);
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't load the rooms/i);
    rerender(<TalkRoomList {...list} rooms={[]} loadingRooms={false} roomsError={false} />);
    expect(screen.getByText("No rooms are open yet")).toBeInTheDocument();
  });
});

describe("useDashboard load status and quiz save retry", () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={["/dashboard"]}>
      <ToastProvider>{children}</ToastProvider>
    </MemoryRouter>
  );
  const get = api.get as unknown as ReturnType<typeof vi.fn>;
  const post = api.post as unknown as ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("reports error, not empty, when the API is down, and recovers on retry", async () => {
    get.mockRejectedValue(new Error("network"));
    const { result } = renderHook(() => useDashboard(), { wrapper });
    await waitFor(() => expect(result.current.resultsStatus).toBe("error"));
    expect(result.current.moodStatus).toBe("error");
    expect(result.current.checkinsStatus).toBe("error");

    get.mockImplementation(async (url: string) => {
      if (url.endsWith("/daily-checkin")) return { data: { checkin: 3 } };
      if (url.endsWith("/daily-checkins")) return { data: { checkins: [] } };
      return { data: { timeline: [], latestResult: null } };
    });
    act(() => result.current.retryHome());
    await waitFor(() => expect(result.current.resultsStatus).toBe("ready"));
    expect(result.current.moodStatus).toBe("ready");
    expect(result.current.dailyMood).toBe(3);
  });

  it("openDiscoverTest opens that quiz from another tab, not the hub", async () => {
    get.mockResolvedValue({ data: { checkin: null, checkins: [], timeline: [], latestResult: null } });
    const { result } = renderHook(() => useDashboard(), { wrapper });
    act(() => result.current.openDiscoverTest("strengths"));
    await waitFor(() => expect(result.current.activeTab).toBe("discover"));
    expect(result.current.discoverView).toBe("test");
    expect(result.current.curDiscoverId).toBe("strengths");
    // Once settled, a plain switch to Quizzes shows the hub again.
    act(() => result.current.setActiveTab("overview"));
    act(() => result.current.setActiveTab("discover"));
    await waitFor(() => expect(result.current.discoverView).toBe("hub"));
  });

  it("keeps the answers when a quiz save fails and Retry sends the same body", async () => {
    get.mockResolvedValue({ data: { checkin: null, checkins: [], timeline: [], latestResult: null } });
    // The provider renders the toast stack, so the Retry button is in the document.
    const { result } = renderHook(() => useDashboard(), { wrapper });
    post.mockRejectedValueOnce(new Error("offline"));
    const test = TESTS.values;
    const answers = test.pairs!.map(() => "A");
    await act(async () => {
      await result.current.finishDiscoverTest("values", test, answers);
    });
    const firstBody = post.mock.calls[0][1];
    // The student still gets a result, and the answers are kept for the next visit.
    expect(result.current.discoverResultData).not.toBeNull();
    expect(loadAll().values?.length).toBe(1);

    post.mockResolvedValueOnce({ data: { id: "res1", aiFeedback: null } });
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
    expect(post.mock.calls[1][1]).toEqual(firstBody);
    await waitFor(() => expect(loadAll().values).toBeUndefined());
    await waitFor(() => expect(result.current.discoverResultData?.resultId).toBe("res1"));
  });

  it("a double click on Retry sends one submission, and none after it worked", async () => {
    get.mockResolvedValue({ data: { checkin: null, checkins: [], timeline: [], latestResult: null } });
    const { result } = renderHook(() => useDashboard(), { wrapper });
    post.mockRejectedValueOnce(new Error("offline"));
    const test = TESTS.values;
    await act(async () => {
      await result.current.finishDiscoverTest("values", test, test.pairs!.map(() => "A"));
    });
    let resolveRetry: (v: unknown) => void = () => {};
    post.mockImplementationOnce(() => new Promise((r) => { resolveRetry = r; }));
    const retry = await screen.findByRole("button", { name: "Retry" });
    fireEvent.click(retry);
    fireEvent.click(retry);
    expect(post).toHaveBeenCalledTimes(2); // original + one retry
    await act(async () => { resolveRetry({ data: { id: "res1", aiFeedback: null } }); });
    fireEvent.click(retry);
    expect(post).toHaveBeenCalledTimes(2);
  });
});

describe("TalkMindly profile load failures", () => {
  const get = api.get as unknown as ReturnType<typeof vi.fn>;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter><ToastProvider>{children}</ToastProvider></MemoryRouter>
  );
  beforeEach(() => vi.clearAllMocks());

  it.each([[403], [408], [429], [400], [500], [undefined]])(
    "status %s shows the error state with Try again, not onboarding",
    async (status) => {
      get.mockRejectedValue(status ? { response: { status } } : new Error("network"));
      render(<TalkMindlyTab />, { wrapper });
      expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't load TalkMindly/i);
      expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
    },
  );

  it("404 means no profile yet and continues to onboarding", async () => {
    get.mockRejectedValue({ response: { status: 404 } });
    render(<TalkMindlyTab />, { wrapper });
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(screen.queryByText(/couldn't load TalkMindly/i)).not.toBeInTheDocument();
  });
});
