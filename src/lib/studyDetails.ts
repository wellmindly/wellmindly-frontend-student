/* Optional year of study and faculty (owner decision, 22 Dec 2026).
   Values are the backend's (wellmindly-backend src/lib/studyDetails.ts,
   PATCH /api/students/me/study-details). Universities only ever see totals
   for groups of 10 or more students. */
import { safeLocal, safeSession } from "./safeStorage";

export const YEAR_OPTIONS = [
  { value: "FIRST", label: "1st year" },
  { value: "SECOND", label: "2nd year" },
  { value: "THIRD", label: "3rd year" },
  { value: "FOURTH_PLUS", label: "4th year or above" },
  { value: "POSTGRADUATE", label: "Postgraduate" },
  { value: "PREFER_NOT", label: "Prefer not to say" },
] as const;

export const FACULTY_OPTIONS = [
  { value: "ARTS_HUMANITIES", label: "Arts and humanities" },
  { value: "BUSINESS", label: "Business" },
  { value: "ENGINEERING_TECH", label: "Engineering and technology" },
  { value: "HEALTH_MEDICINE", label: "Health and medicine" },
  { value: "LAW", label: "Law" },
  { value: "SCIENCES", label: "Sciences" },
  { value: "SOCIAL_SCIENCES", label: "Social sciences" },
  { value: "OTHER", label: "Other" },
  { value: "PREFER_NOT", label: "Prefer not to say" },
] as const;

export type YearOfStudy = (typeof YEAR_OPTIONS)[number]["value"];
export type Faculty = (typeof FACULTY_OPTIONS)[number]["value"];

export interface StudyDetails {
  yearOfStudy: YearOfStudy | null;
  faculty: Faculty | null;
}

export const STUDY_DETAILS_COPY = {
  title: "A bit about your studies",
  body: "Optional. Your university only ever sees totals for groups of 10 or more students, never anything about you.",
  yearLabel: "Year of study",
  facultyLabel: "Faculty",
  save: "Save",
  skip: "Skip for now",
} as const;

export const STUDY_DETAILS_PATH = "/students/me/study-details";
/** The screen after sign-up. */
export const STUDY_DETAILS_ROUTE = "/welcome/studies";

const isYear = (v: unknown): v is YearOfStudy => YEAR_OPTIONS.some((o) => o.value === v);
const isFaculty = (v: unknown): v is Faculty => FACULTY_OPTIONS.some((o) => o.value === v);

/**
 * The study details in a `GET /auth/me` user, or null when the backend is
 * older than the feature (it sends no such keys), in which case the question
 * is not shown anywhere.
 */
export function readStudyDetails(user: unknown): StudyDetails | null {
  if (!user || typeof user !== "object") return null;
  const u = user as Record<string, unknown>;
  if (!("yearOfStudy" in u) || !("faculty" in u)) return null;
  return {
    yearOfStudy: isYear(u.yearOfStudy) ? u.yearOfStudy : null,
    faculty: isFaculty(u.faculty) ? u.faculty : null,
  };
}

/* Set by an email sign-up; the dashboard, once it opens, takes it and shows the
   screen first. A flag rather than a navigation from the sign-up form, whose
   signed-in redirect would win the race. */
const PENDING_KEY = "wellmindly_study_details_pending";
export const markStudyPromptPending = (): void => {
  safeSession.set(PENDING_KEY, "1");
};
/** True once, right after a sign-up on this tab. */
export const takeStudyPromptPending = (): boolean => {
  const pending = safeSession.get(PENDING_KEY) === "1";
  if (pending) safeSession.remove(PENDING_KEY);
  return pending;
};

/* Shown at most once after sign-up, on this device, whatever the answer. */
const PROMPTED_KEY = "wellmindly_study_details_prompted_v1";
export const wasStudyPromptShown = (): boolean => safeLocal.get(PROMPTED_KEY) === "1";
export const markStudyPromptShown = (): void => {
  safeLocal.set(PROMPTED_KEY, "1");
};
