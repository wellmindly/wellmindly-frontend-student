import { Skeleton, SkeletonText } from "../ui";

/* ============================================================================
   TalkMindly loading placeholders, in the same style as Home and Sessions:
   grey blocks the size of what is coming, instead of a lone spinner on an empty
   screen. Each has aria-busy and a screen-reader line; the blocks are hidden.
   ========================================================================= */

/** Room rows, the same box as the real list (min-h-16, rounded-2xl, 44 px icon). */
export function RoomListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" data-testid="talk-rooms-skeleton">
      <span className="sr-only">Loading rooms</span>
      <ul className="space-y-2" aria-hidden="true">
        {Array.from({ length: rows }, (_, i) => (
          <li
            key={i}
            className="flex min-h-16 items-center gap-3.5 rounded-2xl border border-line bg-card px-3.5 py-3"
          >
            <Skeleton className="h-11 w-11 shrink-0 rounded-xl" />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-3/4" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The whole Talk tab before the profile answers: header lines, then the rooms. */
export function TalkTabSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-4" aria-busy="true" data-testid="talk-tab-skeleton">
      <div className="space-y-2 border-b border-ink-200/70 pb-3" aria-hidden="true">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-4 w-full max-w-sm" />
      </div>
      <RoomListSkeleton />
    </div>
  );
}

/** Note cards, the same frame as a loaded note (rounded-3xl, p-5). */
export function NoteBoardSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div aria-busy="true" data-testid="talk-notes-skeleton">
      <span className="sr-only">Loading notes</span>
      <div className="grid grid-cols-1 gap-4" aria-hidden="true">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="rounded-3xl border border-ink-200/70 bg-card p-5 shadow-md">
            <div className="flex items-center gap-3">
              <Skeleton circle className="h-10 w-10" />
              <span className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-16" />
              </span>
            </div>
            <SkeletonText lines={2} className="mt-4" />
            <div className="mt-4 flex gap-2">
              <Skeleton className="h-11 w-20 rounded-full" />
              <Skeleton className="h-11 w-20 rounded-full" />
              <Skeleton className="h-11 w-24 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
