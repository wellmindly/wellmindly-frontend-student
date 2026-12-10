import type { ReactNode } from "react";
import { BrainCircuit, CalendarCheck, ChevronRight, MessageSquare, MessageSquareReply, Sparkles } from "lucide-react";
import { ActionCard } from "../../ui";
import { cn } from "../../../lib/cn";
import { DISCOVER_TEST_ORDER, TESTS, testDuration } from "../../discover/types";
import type { TalkActivityItem } from "../../../lib/talkActivity";

export interface TodayShelfProps {
  /** Tests already in the student's history (completedTestIds). */
  doneIds: ReadonlySet<string>;
  /** Own notes with unseen replies, newest first (useTalkActivity). */
  talkActivity?: TalkActivityItem[];
  /** Name of the Talk room the student was last in this session, if any. */
  lastRoomName?: string | null;
  /** Omitted when WriteMindly is switched off: the row is not drawn. */
  onOpenWrite?: () => void;
  /** Opens Talk; with an item, at that note. */
  onOpenTalk: (item?: TalkActivityItem) => void;
  onStartQuiz: (id: string) => void;
  /** Omitted: no counselor row (e.g. when Home's next step already offers booking). */
  onBookSession?: () => void;
  className?: string;
}

interface ShelfRow {
  key: string;
  title: string;
  support: string;
  icon: ReactNode;
  tint: string;
  onClick: () => void;
}

/** Enough to fill the first visit without turning Home into a menu. */
const MAX_ROWS = 4;

/** First quiz in hub order the student has not taken, or null when all are done. */
export function nextQuizId(doneIds: ReadonlySet<string>): string | null {
  return DISCOVER_TEST_ORDER.find((id) => TESTS[id] && !doneIds.has(id)) ?? null;
}

/**
 * "For today": up to four small things to do after the mood tap, built only
 * from what the app already knows. No streaks, no counts to keep up, no
 * invented content: a row with nothing real behind it is not drawn.
 */
export function TodayShelf({
  doneIds,
  talkActivity = [],
  lastRoomName,
  onOpenWrite,
  onOpenTalk,
  onStartQuiz,
  onBookSession,
  className,
}: TodayShelfProps) {
  const rows: ShelfRow[] = [];
  const reply = talkActivity[0];

  // A reply to their own note is the most personal thing on the shelf, so it leads.
  if (reply) {
    rows.push({
      key: "reply",
      title: "Someone replied to your note",
      support: reply.roomName ? `In ${reply.roomName}` : "Open it in Talk",
      icon: <MessageSquareReply className="h-5 w-5" />,
      tint: "bg-teal-100 text-teal-700",
      onClick: () => onOpenTalk(reply),
    });
  }

  if (onOpenWrite) {
    rows.push({
      key: "write",
      title: "Write it out",
      support: "Type what's on your mind and get a calm reply.",
      icon: <Sparkles className="h-5 w-5" />,
      tint: "bg-plum-100 text-plum-600",
      onClick: onOpenWrite,
    });
  }

  if (!reply) {
    rows.push({
      key: "talk",
      title: lastRoomName ? `See what others said in ${lastRoomName}` : "Read notes from other students",
      support: "Anonymous notes from students like you.",
      icon: <MessageSquare className="h-5 w-5" />,
      tint: "bg-teal-100 text-teal-700",
      onClick: () => onOpenTalk(),
    });
  }

  const quiz = nextQuizId(doneIds);
  if (quiz) {
    const t = TESTS[quiz];
    rows.push({
      key: "quiz",
      title: `Next quiz: ${t.title}`,
      support: testDuration(t.tag),
      icon: <BrainCircuit className="h-5 w-5" />,
      tint: "bg-gold-100 text-gold-800",
      onClick: () => onStartQuiz(quiz),
    });
  }

  if (onBookSession) {
    rows.push({
      key: "book",
      title: "Talk to a counselor",
      support: "Book a private session. You get a meeting link once it's confirmed.",
      icon: <CalendarCheck className="h-5 w-5" />,
      tint: "bg-sage-100 text-sage-700",
      onClick: onBookSession,
    });
  }

  const shown = rows.slice(0, MAX_ROWS);
  if (!shown.length) return null;

  return (
    <section aria-labelledby="today-shelf-heading" className={className}>
      <h2 id="today-shelf-heading" className="mb-2 text-base font-bold text-ink-900">
        For today
      </h2>
      <ul className="space-y-2">
        {shown.map((r) => (
          <li key={r.key}>
            <ActionCard padding="sm" onClick={r.onClick} className="group flex items-center gap-3.5">
              <span
                aria-hidden="true"
                className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", r.tint)}
              >
                {r.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug text-ink-900">{r.title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-500">{r.support}</span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-ink-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
              />
            </ActionCard>
          </li>
        ))}
      </ul>
    </section>
  );
}
