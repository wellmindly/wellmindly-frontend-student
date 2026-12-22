import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import api, { apiErrorMessage } from "../../services/api";
import { Button, useOptionalToast } from "../ui";
import { StudyDetailsFields } from "./StudyDetailsFields";
import { STUDY_DETAILS_COPY as COPY, STUDY_DETAILS_PATH, readStudyDetails, type StudyDetails } from "../../lib/studyDetails";

export const STUDY_DETAILS_SAVED = "Saved.";

/**
 * Profile > Your studies: the same two optional questions as after sign-up.
 * Not shown at all while it can't work: the backend is older than the feature
 * (no keys on /auth/me, or a 404 from the save) or /auth/me can't be loaded.
 * Choosing "Choose…" again clears an answer.
 */
export function StudyDetailsSettings() {
  const toaster = useOptionalToast();
  const [saved, setSaved] = useState<StudyDetails | null>(null);
  const [value, setValue] = useState<StudyDetails | null>(null);
  const [hidden, setHidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      let current: StudyDetails | null = null;
      try {
        const res = await api.get("/auth/me");
        current = readStudyDetails(res?.data?.user);
      } catch {
        // Can't load: the section stays hidden.
      }
      if (!live) return;
      if (!current) {
        setHidden(true);
        return;
      }
      setSaved(current);
      setValue(current);
    })();
    return () => {
      live = false;
    };
  }, []);

  if (hidden || !value || !saved) return null;

  const changed = value.yearOfStudy !== saved.yearOfStudy || value.faculty !== saved.faculty;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!changed || saving) return;
    setSaving(true);
    setError(null);
    try {
      // Both fields: null clears an answer the student took back.
      const res = await api.patch(STUDY_DETAILS_PATH, { yearOfStudy: value.yearOfStudy, faculty: value.faculty });
      const next = readStudyDetails(res.data) ?? value;
      setSaved(next);
      setValue(next);
      toaster?.toast(STUDY_DETAILS_SAVED, { tone: "success" });
    } catch (err) {
      if ((err as { response?: { status?: number } })?.response?.status === 404) {
        setHidden(true);
        return;
      }
      setError(apiErrorMessage(err, "We couldn't save that. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="study-details-heading">
      <h2 id="study-details-heading" className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-ink-500">
        Your studies
      </h2>
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-line bg-card p-4">
        <p className="text-sm leading-relaxed text-ink-600">{COPY.body}</p>
        <StudyDetailsFields value={value} onChange={setValue} disabled={saving} />
        {error && (
          <p role="alert" className="rounded-xl border border-coral-200 bg-coral-50 px-3 py-2 text-sm text-coral-700">
            {error}
          </p>
        )}
        <Button type="submit" variant="outline" fullWidth loading={saving} disabled={!changed}>
          {COPY.save}
        </Button>
      </form>
    </section>
  );
}
