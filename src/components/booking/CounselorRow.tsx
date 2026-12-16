import { Users } from "lucide-react";
import { cn } from "../../lib/cn";
import { Avatar, Skeleton } from "../ui";
import type { Counselor } from "./types";
import { counselorInitials } from "./names";

/* ============================================================================
   CounselorRow
   ----------------------------------------------------------------------------
   Who to see, as the first and smallest decision: one horizontal row of faces
   with "Any" at the front. Most students have no preference, so Any is the
   default and costs nothing; picking a person narrows the times below to theirs.
   Ratings and bio sit one tap away, not in the row.
   ========================================================================= */

export interface CounselorRowProps {
  counselors: Counselor[];
  /** The counselor the times are narrowed to, or null for anyone. */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  loading?: boolean;
}


export function CounselorRow({ counselors, selectedId, onSelect, loading = false }: CounselorRowProps) {
  if (loading) {
    return (
      <div className="flex gap-3" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[4.25rem] w-20 rounded-2xl" />
        ))}
      </div>
    );
  }

  const item = (selected: boolean) =>
    cn(
      "active-press flex min-h-[4.25rem] w-20 shrink-0 cursor-pointer flex-col items-center gap-1 rounded-2xl px-1 pb-1 pt-1.5",
      "transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
      selected ? "bg-plum-50" : "hover:bg-ink-100/60",
    );

  const ring = (selected: boolean) =>
    cn(
      "rounded-full",
      selected ? "ring-2 ring-plum-500 ring-offset-2 ring-offset-card" : "ring-1 ring-ink-200",
    );

  return (
    <div
      role="radiogroup"
      aria-label="Counselor"
      className="-mx-1 flex gap-1 overflow-x-auto px-1 no-scrollbar snap-rail"
    >
      <button
        type="button"
        role="radio"
        aria-checked={selectedId === null}
        onClick={() => onSelect(null)}
        className={item(selectedId === null)}
      >
        <span
          className={cn(
            "flex h-10 w-10 items-center justify-center bg-plum-100 text-plum-700",
            ring(selectedId === null),
          )}
        >
          <Users className="h-5 w-5" aria-hidden="true" />
        </span>
        <span
          className={cn("text-xs", selectedId === null ? "font-bold text-ink-900" : "font-medium text-ink-600")}
        >
          Any
        </span>
      </button>

      {counselors.map((c) => {
        const selected = selectedId === c.id;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c.name}
            onClick={() => onSelect(c.id)}
            className={item(selected)}
          >
            <span className={cn("flex", ring(selected))}>
              <Avatar src={c.avatarUrl} name={c.name} initials={counselorInitials(c.name)} size="sm" />
            </span>
            {/* The full display name: two counselors can share a first name,
                and the student books a person, not a first name. */}
            <span
              className={cn(
                "line-clamp-2 w-full break-words text-center text-xs leading-tight",
                selected ? "font-bold text-ink-900" : "font-medium text-ink-600",
              )}
            >
              {c.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
