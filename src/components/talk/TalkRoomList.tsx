import { BookOpen, ChevronRight, Loader2 } from "lucide-react";
import type { TalkRoom, TalkProfile } from "./types";
import { getAvatarEmoji } from "./types";
import { EmptyState, ErrorState } from "../ui";
import type { TalkActivityItem } from "../../lib/talkActivity";
import { TalkReplyActivity } from "./TalkReplyActivity";
import { TAB_LABELS } from "../dashboard/navLabels";

interface TalkRoomListProps {
  profile: TalkProfile | null;
  rooms: TalkRoom[];
  loadingRooms: boolean;
  /** Set when the rooms request failed. Distinct from "loaded, and there are none". */
  roomsError?: boolean;
  onRetryRooms?: () => void;
  onSelectRoom: (room: TalkRoom) => void;
  /** Opens the nickname editor. Left out, the entry is not shown. */
  onChangeNickname?: () => void;
  /** Own notes with replies not opened yet. Empty or absent: the row is not drawn. */
  activity?: TalkActivityItem[];
  onOpenActivity?: (item: TalkActivityItem) => void;
}

export function TalkRoomList({
  profile,
  rooms,
  loadingRooms,
  roomsError = false,
  onRetryRooms,
  onSelectRoom,
  onChangeNickname,
  activity = [],
  onOpenActivity,
}: TalkRoomListProps) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 text-left animate-fade-in">
      <header className="border-b border-ink-200/70 pb-3">
        {/* Same name as the nav tab; the brand name sits in the subtitle. */}
        <h2 className="font-display text-xl font-semibold leading-tight text-ink-900 sm:text-2xl">{TAB_LABELS.talkmindly}</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-500">TalkMindly · anonymous notes from other students. Read them, or add one of your own.</p>
        {profile?.talkNickname && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
            <span aria-hidden="true" className="text-base leading-none">
              {getAvatarEmoji(profile.talkAvatar || "panda")}
            </span>
            <span>
              Posting as <span className="font-semibold text-ink-800">{profile.talkNickname}</span>
            </span>
            {onChangeNickname && (
              <button
                type="button"
                onClick={onChangeNickname}
                className="-my-3 ml-1 inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              >
                Change nickname
              </button>
            )}
          </p>
        )}
      </header>

      <TalkReplyActivity items={activity} onOpen={onOpenActivity} />

      {loadingRooms ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-plum-600" aria-label="Loading rooms" />
        </div>
      ) : roomsError ? (
        <ErrorState
          title="We couldn't load the rooms"
          description="This is on our side, not yours. Nothing you've written anywhere is affected."
          onRetry={onRetryRooms}
        />
      ) : rooms.length === 0 ? (
        /* A room list is opened by staff, so a student cannot fill this themselves —
           the honest empty state says who does and offers no action that would fail. */
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No rooms are open yet"
          description="Rooms open when your campus turns them on. When one does, it shows up here and you can read before you write anything."
          tone="primary"
        />
      ) : (
        <ul className="space-y-2">
          {rooms.map((room) => (
            <li key={room.id}>
              <button
                type="button"
                onClick={() => onSelectRoom(room)}
                className="group flex min-h-16 w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-line bg-card px-3.5 py-2.5 text-left transition-colors hover:border-plum-200 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-plum-100 text-plum-600"
                >
                  <BookOpen className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-base font-semibold leading-snug text-ink-900">
                    {room.name}
                  </span>
                  {room.description && (
                    <span className="mt-0.5 block truncate text-xs text-ink-500">{room.description}</span>
                  )}
                </span>
                <ChevronRight
                  className="h-5 w-5 shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
