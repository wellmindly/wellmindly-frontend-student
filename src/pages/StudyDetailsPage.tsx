import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import api, { apiErrorMessage } from "../services/api";
import { Button } from "../components/ui";
import { StudyDetailsFields } from "../components/study/StudyDetailsFields";
import { usePageMeta, useNoIndex, PAGE_META } from "../lib/pageMeta";
import { safeRedirectPath } from "../lib/safeRedirect";
import {
  STUDY_DETAILS_COPY as COPY,
  STUDY_DETAILS_PATH,
  markStudyPromptShown,
  readStudyDetails,
  wasStudyPromptShown,
  type StudyDetails,
} from "../lib/studyDetails";

const EMPTY: StudyDetails = { yearOfStudy: null, faculty: null };

/**
 * The one optional screen after sign-up. Shown at most once on this device;
 * skipped without a trace when the backend is older than the feature (no
 * study-details keys on /auth/me, or a 404 from the save), when the student
 * has already answered, or when it was shown before. `?next=` is where the
 * student was going (an in-app path only).
 */
export function StudyDetailsPage() {
  usePageMeta(PAGE_META.studyDetails);
  useNoIndex();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeRedirectPath(params.get("next")) ?? "/dashboard";
  const [ready, setReady] = useState(false);
  const [value, setValue] = useState<StudyDetails>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const leave = useCallback(() => navigate(next, { replace: true }), [navigate, next]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (wasStudyPromptShown()) {
      leave();
      return;
    }
    (async () => {
      let current: StudyDetails | null = null;
      try {
        const res = await api.get("/auth/me");
        current = readStudyDetails(res?.data?.user);
      } catch {
        // Offline or a server error: go on rather than hold the student here.
      }
      if (!current || current.yearOfStudy || current.faculty) {
        leave();
        return;
      }
      markStudyPromptShown();
      setReady(true);
    })();
  }, [leave]);

  const chosen = Boolean(value.yearOfStudy || value.faculty);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!chosen) {
      leave();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      // Only the answers given: an unanswered question stays not given.
      const body: Partial<StudyDetails> = {};
      if (value.yearOfStudy) body.yearOfStudy = value.yearOfStudy;
      if (value.faculty) body.faculty = value.faculty;
      await api.patch(STUDY_DETAILS_PATH, body);
      leave();
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) {
        leave();
        return;
      }
      setError(apiErrorMessage(err, "We couldn't save that. Please try again, or skip for now."));
      setSaving(false);
    }
  };

  if (!ready) {
    return <div className="min-h-screen bg-paper" aria-busy="true" />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper font-sans text-ink-900 pt-[var(--safe-area-top)] pb-[var(--safe-area-bottom)]">
      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <form onSubmit={save} className="space-y-6 rounded-3xl border border-line bg-card p-6 shadow-sm sm:p-8">
          <div className="space-y-2">
            <span aria-hidden="true" className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-plum-50 text-plum-700">
              <GraduationCap className="h-5 w-5" />
            </span>
            <h1 className="font-display text-2xl font-semibold leading-tight text-ink-900">{COPY.title}</h1>
            <p className="text-sm leading-relaxed text-ink-600">{COPY.body}</p>
          </div>

          <StudyDetailsFields value={value} onChange={setValue} disabled={saving} />

          {error && (
            <p role="alert" className="rounded-xl border border-coral-200 bg-coral-50 px-3 py-2 text-sm text-coral-700">
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="submit" fullWidth loading={saving} disabled={!chosen}>
              {COPY.save}
            </Button>
            <Button type="button" variant="ghost" fullWidth onClick={leave} disabled={saving}>
              {COPY.skip}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}
