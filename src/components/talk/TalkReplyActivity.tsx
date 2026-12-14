import { ChevronRight, MessageCircle } from "lucide-react";
import type { TalkActivityItem } from "../../lib/talkActivity";

interface TalkReplyActivityProps {
  items?: TalkActivityItem[];
  onOpen?: (item: TalkActivityItem) => void;
}

/**
 * "New replies on your notes": a short list, drawn only when there is something to
 * read. No count, no replier, no timer: the row says someone replied, and tapping it
 * opens the replies.
 */
export function TalkReplyActivity({ items = [], onOpen }: TalkReplyActivityProps) {
  if (items.length === 0 || !onOpen) return null;
  return (
    <section aria-labelledby="talk-new-replies" className="rounded-2xl border border-plum-200 bg-plum-50/60 p-3 text-left">
      <h3 id="talk-new-replies" className="px-1 pb-2 font-display text-sm font-semibold text-ink-900">
        New replies on your notes
      </h3>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item.noteId}>
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="active-press group flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl border border-line bg-card px-3 py-2 text-left transition-colors hover:border-plum-200 hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-plum-100 text-plum-600"
              >
                <MessageCircle className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink-900">{item.notePreview}</span>
                <span className="mt-0.5 block truncate text-xs text-ink-500">Someone replied · {item.roomName}</span>
              </span>
              <ChevronRight
                className="h-5 w-5 shrink-0 text-ink-300 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
