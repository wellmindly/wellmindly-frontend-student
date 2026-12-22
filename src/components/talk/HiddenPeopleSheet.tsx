import { useEffect, useState } from "react";
import { EyeOff } from "lucide-react";
import api, { apiErrorMessage } from "../../services/api";
import { EmptyState, ErrorState, Sheet, useOptionalToast } from "../ui";
import { getAvatarEmoji } from "./types";

/** A person the student hid in TalkMindly (backend `GET /talk/blocks`).
 *  No account id: the nickname and avatar are the ones their post showed. */
export interface TalkBlock {
  id: string;
  nickname: string;
  avatar: string | null;
  createdAt: string;
}

export const UNHIDDEN_TOAST = "You'll see their notes and replies again.";

interface HiddenPeopleSheetProps {
  open: boolean;
  onClose: () => void;
}

/** The people the student has hidden, newest first, each with Unhide. */
export function HiddenPeopleSheet({ open, onClose }: HiddenPeopleSheetProps) {
  const toaster = useOptionalToast();
  const [blocks, setBlocks] = useState<TalkBlock[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchBlocks = () =>
    api.get("/talk/blocks").then(
      (res) => {
        setBlocks(Array.isArray(res.data?.blocks) ? res.data.blocks : []);
      },
      (err: unknown) => {
        setLoadError(apiErrorMessage(err, "We couldn't load the people you've hidden."));
      },
    );

  /** Retry after a failed load. */
  const reload = () => {
    setLoadError("");
    setBlocks(null);
    void fetchBlocks();
  };

  // Loaded each time the sheet opens, so a hide made in a room shows up. The
  // parent gives each opening a new key, so the state above starts fresh and
  // the effect only sets state once the request answers.
  useEffect(() => {
    if (open) void fetchBlocks();
  }, [open]);

  const unhide = async (block: TalkBlock) => {
    if (busyId) return;
    setBusyId(block.id);
    setActionError("");
    try {
      await api.delete(`/talk/blocks/${encodeURIComponent(block.id)}`);
      // removed:false means it was already gone; either way it is not hidden now.
      setBlocks((prev) => (prev ? prev.filter((b) => b.id !== block.id) : prev));
      toaster?.toast(UNHIDDEN_TOAST, { tone: "success" });
    } catch (err) {
      setActionError(apiErrorMessage(err, "We couldn't unhide them. Please try again."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Hidden people" size="sm">
      <div className="space-y-3 text-left">
        <p className="text-sm leading-relaxed text-ink-600">
          You don't see notes or replies from these people. They aren't told.
        </p>

        {actionError && (
          <p role="alert" className="rounded-xl border border-coral-200 bg-coral-50 px-3 py-2 text-sm text-coral-700">
            {actionError}
          </p>
        )}

        {loadError ? (
          <ErrorState title="We couldn't load this list" description={loadError} onRetry={reload} />
        ) : blocks === null ? (
          <p role="status" className="py-6 text-center text-sm text-ink-500">
            Loading…
          </p>
        ) : blocks.length === 0 ? (
          <EmptyState
            icon={<EyeOff className="h-5 w-5" aria-hidden="true" />}
            title="You haven't hidden anyone"
            description={'To hide someone, choose "Hide notes from this person" on one of their notes or replies.'}
          />
        ) : (
          <ul className="divide-y divide-ink-200/70 rounded-2xl border border-ink-200/70 bg-card">
            {blocks.map((block) => (
              <li key={block.id} className="flex items-center gap-3 px-4 py-2">
                <span aria-hidden="true" className="text-xl leading-none">
                  {getAvatarEmoji(block.avatar || "panda")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink-900">{block.nickname}</span>
                  <span className="block text-xs text-ink-500">
                    Hidden{" "}
                    <time dateTime={block.createdAt}>
                      {new Date(block.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                    </time>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void unhide(block)}
                  disabled={busyId !== null}
                  aria-label={`Unhide ${block.nickname}`}
                  className="min-h-11 min-w-11 shrink-0 cursor-pointer rounded-xl border border-ink-200 bg-card px-4 text-sm font-semibold text-ink-800 hover:bg-paper-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busyId === block.id ? "Unhiding…" : "Unhide"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
