import { BookOpen, ChevronRight, Home, MessageCircle, Moon, Users } from "lucide-react";
import { RoomListSkeleton } from "./TalkSkeletons";
import type { LucideIcon } from "lucide-react";
import type { TalkRoom, TalkProfile } from "./types";
import { getAvatarEmoji } from "./types";
import { EmptyState, ErrorState } from "../ui";
import type { TalkActivityItem } from "../../lib/talkActivity";
import { TalkReplyActivity } from "./TalkReplyActivity";
import { TAB_LABELS } from "../dashboard/navLabels";
import { cn } from "../../lib/cn";

interface RoomLook {
  icon: LucideIcon;
  tint: string;
}

/* Rooms are created by staff, so names vary. Match on a word in the name and
   fall back to a neutral speech bubble; a room is never left without an icon. */
const ROOM_LOOKS: { match: RegExp; look: RoomLook }[] = [
  { match: /exam|study|deadline|final|class|assignment/i, look: { icon: BookOpen, tint: "bg-gold-100 text-gold-700" } },
  { match: /home|family|away/i, look: { icon: Home, tint: "bg-coral-100 text-coral-700" } },
  { match: /friend|lonel|people|social|roommate/i, look: { icon: Users, tint: "bg-teal-100 text-teal-700" } },
  { match: /sleep|night|tired|rest/i, look: { icon: Moon, tint: "bg-plum-100 text-plum-700" } },
];
const DEFAULT_LOOK: RoomLook = { icon: MessageCircle, tint: "bg-sage-100 text-sage-700" };

export function roomLook(name: string): RoomLook {
  return ROOM_LOOKS.find((r) => r.match.test(name))?.look ?? DEFAULT_LOOK;
}

interface TalkRoomListProps {
  profile: TalkProfile | null;
  rooms: TalkRoom[];
  loadingRooms: boolean;
  /** Set when the rooms request failed. Distinct from "loaded, and there are none". */
  roomsError?: boolean;
  onRetryRooms?: () => void;
  onSelectRoom: (room: TalkRoom) => void;
  /** The room the student was last in this session; it is pinned first as "Continue". */
  lastRoomId?: string | null;
  /** Opens the nickname editor. Left out, the entry is not shown. */
  onChangeNickname?: () => void;
  /** Opens the list of people this student has hidden. */
  onOpenHiddenPeople?: () => void;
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
  lastRoomId = null,
  onChangeNickname,
  onOpenHiddenPeople,
  activity = [],
  onOpenActivity,
}: TalkRoomListProps) {
  const last = lastRoomId ? rooms.find((r) => r.id === lastRoomId) : undefined;
  const ordered = last ? [last, ...rooms.filter((r) => r.id !== last.id)] : rooms;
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
                className="active-press -my-3 ml-1 inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              >
                Change nickname
              </button>
            )}
            {onOpenHiddenPeople && (
              <button
                type="button"
                onClick={onOpenHiddenPeople}
                className="active-press -my-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-xs font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
              >
                Hidden people
              </button>
            )}
          </p>
        )}
      </header>

      <TalkReplyActivity items={activity} onOpen={onOpenActivity} />

      {loadingRooms ? (
        <RoomListSkeleton />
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
          {ordered.map((room) => {
            const { icon: Icon, tint } = roomLook(room.name);
            const isLast = room.id === last?.id;
            return (
              <li key={room.id}>
                <button
                  type="button"
                  onClick={() => onSelectRoom(room)}
                  className={cn(
                    "active-press group flex min-h-16 w-full cursor-pointer items-center gap-3.5 rounded-2xl border bg-card px-3.5 py-3 text-left transition-colors hover:border-plum-200 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
                    isLast ? "border-plum-200" : "border-line",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", tint)}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    {isLast && (
                      <span className="block text-2xs font-bold uppercase tracking-wide text-plum-700">Continue</span>
                    )}
                    <span className="block truncate font-display text-base font-semibold leading-snug text-ink-900">
                      {room.name}
                    </span>
                    {room.description && (
                      <span className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-500">{room.description}</span>
                    )}
                  </span>
                  <ChevronRight
                    className="h-5 w-5 shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
