import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";

vi.mock("../services/api", () => ({
  default: { get: vi.fn(), patch: vi.fn() },
  apiErrorMessage: (e: { response?: { data?: { error?: string } } }, fallback: string) => e?.response?.data?.error || fallback,
}));

import api from "../services/api";
import { ToastProvider } from "../components/ui";
import { StudyDetailsPage } from "../pages/StudyDetailsPage";
import { StudyDetailsSettings, STUDY_DETAILS_SAVED } from "../components/study/StudyDetailsSettings";
import { FACULTY_OPTIONS, YEAR_OPTIONS, readStudyDetails } from "../lib/studyDetails";

/* Owner decision, 22 Dec 2026: an optional year and faculty question after
   sign-up (once, skippable) and in Profile. Backend: PATCH
   /api/students/me/study-details, and the values on GET /auth/me. */

const get = api.get as unknown as ReturnType<typeof vi.fn>;
const patch = api.patch as unknown as ReturnType<typeof vi.fn>;

const me = (extra: Record<string, unknown>) => Promise.resolve({ data: { user: { id: "u1", role: "STUDENT", ...extra } } });
const NEW_BACKEND = { yearOfStudy: null, faculty: null };

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function renderPage(url = "/welcome/studies?next=%2Fdashboard%3Ftab%3Dcheckin") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/welcome/studies" element={<StudyDetailsPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("readStudyDetails", () => {
  it("is null for an older backend (no keys), and reads known values only", () => {
    expect(readStudyDetails({ id: "u1" })).toBeNull();
    expect(readStudyDetails({ yearOfStudy: null, faculty: null })).toEqual({ yearOfStudy: null, faculty: null });
    expect(readStudyDetails({ yearOfStudy: "THIRD", faculty: "NOPE" })).toEqual({ yearOfStudy: "THIRD", faculty: null });
  });

  it("uses the backend's values and the agreed labels", () => {
    expect(YEAR_OPTIONS.map((o) => [o.value, o.label])).toEqual([
      ["FIRST", "1st year"], ["SECOND", "2nd year"], ["THIRD", "3rd year"],
      ["FOURTH_PLUS", "4th year or above"], ["POSTGRADUATE", "Postgraduate"], ["PREFER_NOT", "Prefer not to say"],
    ]);
    expect(FACULTY_OPTIONS.map((o) => [o.value, o.label])).toEqual([
      ["ARTS_HUMANITIES", "Arts and humanities"], ["BUSINESS", "Business"],
      ["ENGINEERING_TECH", "Engineering and technology"], ["HEALTH_MEDICINE", "Health and medicine"],
      ["LAW", "Law"], ["SCIENCES", "Sciences"], ["SOCIAL_SCIENCES", "Social sciences"],
      ["OTHER", "Other"], ["PREFER_NOT", "Prefer not to say"],
    ]);
  });
});

describe("After sign-up: A bit about your studies", () => {
  it("shows the exact copy, both questions and the two buttons", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: "A bit about your studies" })).toBeInTheDocument();
    expect(screen.getByText("Optional. Your university only ever sees totals for groups of 10 or more students, never anything about you.")).toBeInTheDocument();
    expect(screen.getByLabelText("Year of study")).toBeInTheDocument();
    expect(screen.getByLabelText("Faculty")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled(); // nothing chosen yet
    expect(screen.getByRole("button", { name: "Skip for now" })).toBeEnabled();
  });

  it("Skip for now stores nothing and goes where the student was going", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Skip for now" }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/dashboard?tab=checkin");
    expect(patch).not.toHaveBeenCalled();
  });

  it("Save sends only the answers given, then continues", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    patch.mockResolvedValue({ data: { yearOfStudy: "SECOND", faculty: null } });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Year of study"), { target: { value: "SECOND" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/students/me/study-details", { yearOfStudy: "SECOND" }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/dashboard?tab=checkin");
  });

  it("shows the server's message when the save fails, and stays", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    patch.mockRejectedValue({ response: { status: 400, data: { error: "Choose one of the listed options, or clear the answer." } } });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Faculty"), { target: { value: "LAW" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose one of the listed options, or clear the answer.");
    expect(screen.queryByTestId("where")).toBeNull();
  });

  it("a 404 from the save (older backend) just continues", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    patch.mockRejectedValue({ response: { status: 404, data: {} } });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Faculty"), { target: { value: "LAW" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByTestId("where")).toHaveTextContent("/dashboard?tab=checkin");
  });

  it.each([
    ["an older backend (no keys on /auth/me)", () => me({})],
    ["a student who already answered", () => me({ yearOfStudy: "FIRST", faculty: null })],
    ["/auth/me failing", () => Promise.reject(new Error("offline"))],
  ])("is skipped for %s", async (_label, answer) => {
    get.mockImplementation(answer);
    renderPage();
    expect(await screen.findByTestId("where")).toHaveTextContent("/dashboard?tab=checkin");
    expect(screen.queryByRole("heading", { name: "A bit about your studies" })).toBeNull();
  });

  it("is shown at most once", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    const first = renderPage();
    await screen.findByRole("heading", { name: "A bit about your studies" });
    first.unmount();
    renderPage();
    expect(await screen.findByTestId("where")).toHaveTextContent("/dashboard?tab=checkin");
  });

  it("only continues to an in-app path", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    renderPage("/welcome/studies?next=https%3A%2F%2Fevil.example");
    fireEvent.click(await screen.findByRole("button", { name: "Skip for now" }));
    expect(await screen.findByTestId("where")).toHaveTextContent(/^\/dashboard$/);
  });
});

describe("Profile: Your studies", () => {
  const renderSettings = () =>
    render(
      <ToastProvider>
        <StudyDetailsSettings />
      </ToastProvider>,
    );

  it("is not shown with an older backend", async () => {
    get.mockReturnValue(me({}));
    const { container } = renderSettings();
    await waitFor(() => expect(get).toHaveBeenCalledWith("/auth/me"));
    await new Promise((r) => setTimeout(r, 0));
    expect(within(container).queryByText("Your studies")).toBeNull();
  });

  it("shows the saved answers; changing one and Save sends both (null clears)", async () => {
    get.mockReturnValue(me({ yearOfStudy: "THIRD", faculty: "LAW" }));
    patch.mockResolvedValue({ data: { yearOfStudy: "THIRD", faculty: null } });
    renderSettings();
    expect(await screen.findByText("Your studies")).toBeInTheDocument();
    expect(screen.getByLabelText("Year of study")).toHaveValue("THIRD");
    expect(screen.getByLabelText("Faculty")).toHaveValue("LAW");
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Faculty"), { target: { value: "" } });
    fireEvent.click(save);
    await waitFor(() => expect(patch).toHaveBeenCalledWith("/students/me/study-details", { yearOfStudy: "THIRD", faculty: null }));
    expect(await screen.findByText(STUDY_DETAILS_SAVED)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("shows an error and keeps the change when the save fails", async () => {
    get.mockReturnValue(me(NEW_BACKEND));
    patch.mockRejectedValue({ response: { status: 500, data: {} } });
    renderSettings();
    fireEvent.change(await screen.findByLabelText("Year of study"), { target: { value: "POSTGRADUATE" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't save that. Please try again.");
    expect(screen.getByLabelText("Year of study")).toHaveValue("POSTGRADUATE");
  });
});
