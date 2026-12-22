import { ChevronDown } from "lucide-react";
import { Field } from "../ui";
import { cn } from "../../lib/cn";
import {
  FACULTY_OPTIONS,
  STUDY_DETAILS_COPY,
  YEAR_OPTIONS,
  type Faculty,
  type StudyDetails,
  type YearOfStudy,
} from "../../lib/studyDetails";

interface StudyDetailsFieldsProps {
  value: StudyDetails;
  onChange: (next: StudyDetails) => void;
  disabled?: boolean;
}

const selectClass = cn(
  "h-12 w-full appearance-none rounded-xl border border-ink-200 bg-card pl-4 pr-10 text-base text-ink-900 sm:text-sm",
  "transition-[border-color,box-shadow] duration-150 hover:border-ink-300",
  "focus:border-plum-400 focus:outline-none focus:ring-4 focus:ring-plum-500/12",
  "disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-400",
);

/** The two optional questions, as native selects (the platform picker on phones). */
export function StudyDetailsFields({ value, onChange, disabled }: StudyDetailsFieldsProps) {
  return (
    <div className="space-y-4">
      <Field label={STUDY_DETAILS_COPY.yearLabel}>
        {({ inputId, describedBy }) => (
          <div className="relative">
            <select
              id={inputId}
              aria-describedby={describedBy}
              className={selectClass}
              value={value.yearOfStudy ?? ""}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, yearOfStudy: (e.target.value || null) as YearOfStudy | null })}
            >
              <option value="">Choose…</option>
              {YEAR_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          </div>
        )}
      </Field>
      <Field label={STUDY_DETAILS_COPY.facultyLabel}>
        {({ inputId, describedBy }) => (
          <div className="relative">
            <select
              id={inputId}
              aria-describedby={describedBy}
              className={selectClass}
              value={value.faculty ?? ""}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, faculty: (e.target.value || null) as Faculty | null })}
            >
              <option value="">Choose…</option>
              {FACULTY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          </div>
        )}
      </Field>
    </div>
  );
}
