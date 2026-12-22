import { motion } from "framer-motion";
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  AlertCircle,
  Trash2,
  Flag,
  EyeOff,
  PenLine,
} from "lucide-react";
import { SegmentedControl, ErrorState } from "../ui";
import type { TalkRoom, TalkNote } from "./types";
import { getAvatarEmoji } from "./types";
import type { TalkActivityItem } from "../../lib/talkActivity";
import { TalkReplyActivity } from "./TalkReplyActivity";
import { NoteBoardSkeleton } from "./TalkSkeletons";
import { capitalize, formatFullDate, formatRelative } from "../../lib/format";

interface TalkNoteBoardProps {
  selectedRoom: TalkRoom | null;
  onBackToRooms: () => void;
  sortOrder: "recent" | "interactive";
  setSortOrder: (order: "recent" | "interactive") => void;
  loadingNotes: boolean;
  notesError?: boolean;
  onRetryNotes?: () => void;
  notes: TalkNote[];
  /** The notes route pages; a full page means older notes may be waiting. */
  hasOlderNotes?: boolean;
  loadingOlder?: boolean;
  olderError?: boolean;
  onLoadOlder?: () => void;
  onReact: (noteId: string, type: string) => void;
  onSelectNote: (note: TalkNote) => void;
  onOpenDropNote: () => void;
  onRequestReportNote: (noteId: string) => void;
  /** Hide everything from the author of someone else's note (confirm first). */
  onRequestHideAuthorOfNote: (noteId: string) => void;
  onRequestDeleteNote: (noteId: string) => void;
  /** Own notes with replies not opened yet (shown above the notes, like on the room list). */
  activity?: TalkActivityItem[];
  onOpenActivity?: (item: TalkActivityItem) => void;
}

export function TalkNoteBoard({
  selectedRoom,
  onBackToRooms,
  sortOrder,
  setSortOrder,
  loadingNotes,
  notesError = false,
  onRetryNotes,
  notes,
  hasOlderNotes = false,
  loadingOlder = false,
  olderError = false,
  onLoadOlder,
  onReact,
  onSelectNote,
  onOpenDropNote,
  onRequestReportNote,
  onRequestHideAuthorOfNote,
  onRequestDeleteNote,
  activity,
  onOpenActivity,
}: TalkNoteBoardProps) {
  return (
    <div className="animate-fade-in">
      {/* Room subheader. The title row and the sort control stack below `sm`: sharing
          one line at 375px pushed the Recent/Interactive toggle off the right edge. */}
      <div className="border-b border-ink-200/70 py-3 sm:flex sm:items-center sm:justify-between sm:gap-4 sm:py-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label="Back to rooms"
            onClick={onBackToRooms}
            // This is the only way back to the room list, and p-2 around a
            // 16px icon measured 34x34 at 375. Sized to the 44px target.
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center hover:bg-ink-100 border border-ink-200/70 rounded-xl text-ink-500 hover:text-ink-900 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <div className="min-w-0 text-left">
            <h3 className="font-display font-semibold text-ink-900 text-base leading-tight sm:text-lg">
              {selectedRoom?.name}
            </h3>
            <p className="text-2xs text-ink-500 mt-0.5 truncate">{selectedRoom?.description}</p>
          </div>
        </div>

        {/* Sorting Toggles - full width on its own row on mobile, inline from sm up.
            With zero or one note there is nothing to reorder, so it stays out of the way. */}
        {notes.length > 1 && (
        <div className="mt-3 sm:mt-0 sm:shrink-0">
          <SegmentedControl<"recent" | "interactive">
            label="Sort notes"
            value={sortOrder}
            onChange={setSortOrder}
            options={[
              { value: "recent", label: "Recent" },
              { value: "interactive", label: "Popular" },
            ]}
          />
        </div>
        )}
      </div>

      {/* Notes area. The tail padding clears the extended FAB, which floats over the
          page (and, on mobile, above the bottom nav) - without it the last note hides
          under the button. */}
      <div className="py-5 pb-28 sm:py-6">
        <div className="max-w-2xl mx-auto">
          {!loadingNotes && !notesError && (
            <div className="mb-4 empty:hidden">
              <TalkReplyActivity items={activity} onOpen={onOpenActivity} />
            </div>
          )}
          {loadingNotes ? (
            <NoteBoardSkeleton />
          ) : notesError ? (
            <ErrorState
              title="We couldn't load the notes"
              description="This is on our side, not yours. Check your connection and try again."
              onRetry={onRetryNotes}
            />
          ) : notes.length === 0 ? (
            <div className="px-4 py-14 text-center">
              <MessageSquare className="mx-auto mb-3 h-10 w-10 text-ink-300" aria-hidden="true" />
              <h4 className="font-display text-lg font-semibold text-ink-900">Quiet in here right now</h4>
              <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-ink-500">
                No notes yet. Yours could be the first one other students read.
              </p>
              {/* The only write action on an empty board: the floating button is hidden
                  until there is a first note, so there is one thing to tap. */}
              <button
                type="button"
                onClick={onOpenDropNote}
                className="mt-5 inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-none bg-plum-500 px-5 text-sm font-bold text-plum-50 transition-colors hover:bg-plum-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              >
                <PenLine className="h-4 w-4" aria-hidden="true" />
                Write the first note
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {notes.map((note) => {
                const meTooReacted = note.reactions.some((r) => r.isMine && r.type === "METOO");
                const supportReacted = note.reactions.some((r) => r.isMine && r.type === "SUPPORT");
                const hugReacted = note.reactions.some((r) => r.isMine && r.type === "HUG");

                const isFlagged = note.status === "FLAGGED" || note.status === "REJECTED";

                // "2h ago", "Yesterday", "Dec 9": a bare "2:22 PM" next to "Dec 9" did not say which day.
                const stamp = capitalize(formatRelative(note.createdAt));

                return (
                  <motion.div
                    key={note.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`border rounded-3xl p-5 shadow-md flex flex-col justify-between transition-all duration-300 ${
                      isFlagged
                        ? "border-coral-200 bg-coral-50"
                        : "bg-card border-ink-200/70 hover:shadow-lg"
                    }`}
                  >
                    <div>
                      {/* Safety Flag Banner */}
                      {isFlagged && (
                        <div
                          role="status"
                          className="mb-4 px-3.5 py-2 bg-coral-50 border border-coral-200 text-coral-600 text-xs rounded-xl flex items-center gap-2 font-bold leading-normal"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>
                            {note.status === "FLAGGED" ? (
                              "Only you can see this. Someone on our team will read it."
                            ) : (
                              <>
                                Muted: Flagged by safety moderation because: <i>&quot;{note.moderationReason || "Violates community guidelines"}&quot;</i>. Only visible to you.
                              </>
                            )}
                          </span>
                        </div>
                      )}

                      {/* Header */}
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">{getAvatarEmoji(note.avatar)}</span>
                          <div className="text-left">
                            <div className="text-xs font-bold text-ink-900">{note.nickname}</div>
                            <div className="text-2xs text-ink-500">
                              <time dateTime={new Date(note.createdAt).toISOString()} title={formatFullDate(note.createdAt)}>{stamp}</time>
                            </div>
                          </div>
                        </div>

                        {/* Delete and Report sit next to each other and do very
                            different things, so at 26x26 (p-1.5 around a 14px
                            icon) a mis-tap on mobile was cheap. Both are 44px
                            targets now; the icons themselves are unchanged. */}
                        <div className="flex gap-1">
                          {note.isMine && (
                            <button
                              type="button"
                              aria-label="Delete your note"
                              onClick={() => onRequestDeleteNote(note.id)}
                              className="flex h-11 w-11 items-center justify-center text-ink-400 hover:text-coral-600 rounded-lg hover:bg-ink-100 transition-all duration-200 border-none bg-transparent cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {/* Reporting your own note makes no sense; Delete is the action there. */}
                          {!isFlagged && !note.isMine && (
                            <button
                              type="button"
                              aria-label="Report this note"
                              onClick={() => onRequestReportNote(note.id)}
                              className="flex h-11 w-11 items-center justify-center text-ink-400 hover:text-gold-600 rounded-lg hover:bg-ink-100 transition-all duration-200 border-none bg-transparent cursor-pointer"
                            >
                              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {!note.isMine && (
                            <button
                              type="button"
                              aria-label="Hide notes from this person"
                              title="Hide notes from this person"
                              onClick={() => onRequestHideAuthorOfNote(note.id)}
                              className="flex h-11 w-11 items-center justify-center text-ink-400 hover:text-ink-700 rounded-lg hover:bg-ink-100 transition-all duration-200 border-none bg-transparent cursor-pointer"
                            >
                              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Content */}
                      <blockquote className="text-sm text-ink-800 leading-relaxed font-normal mb-5 text-left font-reflective">
                        {note.content}
                      </blockquote>
                    </div>

                    {/* Footer */}
                    <div className="mt-auto border-t border-ink-200/70 pt-3">
                      <div className="flex flex-wrap gap-1.5">
                        <ReactionButton
                          label="Me too"
                          count={note.meTooCount}
                          pressed={meTooReacted}
                          disabled={isFlagged}
                          activeClass="bg-plum-100 text-plum-700"
                          onClick={() => onReact(note.id, "METOO")}
                        />
                        <ReactionButton
                          label="Support"
                          count={note.reactions.filter((r) => r.type === "SUPPORT").length}
                          pressed={supportReacted}
                          disabled={isFlagged}
                          activeClass="bg-coral-50 text-coral-700"
                          onClick={() => onReact(note.id, "SUPPORT")}
                        />
                        <ReactionButton
                          label="Been there"
                          count={note.reactions.filter((r) => r.type === "HUG").length}
                          pressed={hugReacted}
                          disabled={isFlagged}
                          activeClass="bg-gold-100 text-gold-700"
                          onClick={() => onReact(note.id, "HUG")}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectNote(note)}
                        // The reaction buttons beside this are already min-h-11;
                        // this one was 20px tall, which made the replies drawer
                        // the hardest thing on the card to open on a phone.
                        className="mt-1 flex min-h-11 cursor-pointer items-center gap-1.5 whitespace-nowrap border-none bg-transparent text-xs font-bold text-plum-600 hover:text-plum-hover"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{note.replies.length === 0 ? "Reply" : note.replies.length === 1 ? "1 reply" : `${note.replies.length} replies`}</span>
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
          {!loadingNotes && !notesError && hasOlderNotes && notes.length > 0 && onLoadOlder && (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={onLoadOlder}
                disabled={loadingOlder}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-ink-200 bg-card px-5 text-sm font-semibold text-ink-800 hover:bg-ink-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 disabled:cursor-wait disabled:opacity-60"
              >
                {loadingOlder && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                {loadingOlder ? "Loading" : olderError ? "Try again" : "Show older notes"}
              </button>
              {olderError && (
                <p role="alert" className="mt-2 text-sm text-danger">
                  We couldn&rsquo;t load older notes.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Extended FAB. A bare 56px circle with a pen glyph read as decoration - nothing
          on it said "you can write here". The label is always visible. It floats above
          the mobile bottom nav (and the home-indicator inset), and drops to the normal
          corner on desktop where there is no bottom nav. */}
      {(notes.length > 0 || loadingNotes || notesError) && (
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--bottom-nav-height)+1rem+var(--safe-area-bottom)+var(--consent-h))] z-[var(--z-nav)] flex justify-end px-4 sm:px-6 lg:bottom-[calc(1.5rem+var(--safe-area-bottom)+var(--consent-h))]">
        <motion.button
          type="button"
          onClick={onOpenDropNote}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          className="pointer-events-auto inline-flex min-h-14 items-center gap-2.5 rounded-full bg-plum-500 pl-5 pr-6 text-sm font-bold text-plum-50 shadow-lg transition-colors hover:bg-plum-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 cursor-pointer border-none"
        >
          <PenLine className="h-5 w-5 shrink-0" aria-hidden="true" />
          Write a note
        </motion.button>
      </div>
      )}
    </div>
  );
}

/** A labelled reaction: icon, words and (when anyone has reacted) the count. */
function ReactionButton({
  label,
  count,
  pressed,
  disabled,
  activeClass,
  onClick,
}: {
  label: string;
  count: number;
  pressed: boolean;
  disabled: boolean;
  activeClass: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={count > 0 ? `${label}, ${count}` : label}
      onClick={() => !disabled && onClick()}
      disabled={disabled}
      className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-none px-3 text-xs font-semibold transition-colors ${
        pressed ? activeClass : "bg-paper-2 text-ink-600 hover:text-ink-900"
      } ${disabled ? "cursor-not-allowed opacity-35" : ""}`}
    >
      <span>{label}</span>
      {count > 0 && <span className="tabular-nums">{count}</span>}
    </button>
  );
}
