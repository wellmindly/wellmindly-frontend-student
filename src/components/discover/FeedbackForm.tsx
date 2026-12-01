import { useState } from "react";
import { Check, ThumbsDown, ThumbsUp } from "lucide-react";
import api from "../../services/api";
import { Button, Textarea } from "../ui";
import { cn } from "../../lib/cn";
import { hapticSuccess } from "../../lib/native";

interface FeedbackFormProps {
  resultId: string;
}

/**
 * The API stores one integer rating (1-5) and optional free text per result.
 * Two thumbs map onto the ends of that scale, so rows saved by the old
 * six-question form and rows saved here read the same way to anyone counting
 * ratings: 5 means it helped, 1 means it did not.
 */
export const THUMB_RATING = { up: 5, down: 1 } as const;
type Thumb = keyof typeof THUMB_RATING;

/**
 * "Was this helpful?" - one row. A tap sends the rating at once, then an
 * optional comment box opens; sending a comment re-sends the same rating with
 * the text (the endpoint upserts per result). Nothing is required.
 */
export function FeedbackForm({ resultId }: FeedbackFormProps) {
  const [thumb, setThumb] = useState<Thumb | null>(null);
  const [comment, setComment] = useState("");
  const [commentSent, setCommentSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (t: Thumb, comments?: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/quizzes/${resultId}/feedback`, {
        rating: THUMB_RATING[t],
        ...(comments ? { comments } : {}),
      });
      return true;
    } catch (err) {
      console.error("Failed to submit quiz feedback:", err);
      setError("We couldn't send that. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const pick = async (t: Thumb) => {
    if (busy || t === thumb) return;
    const previous = thumb;
    setThumb(t);
    if (await send(t, commentSent ? comment.trim() : undefined)) hapticSuccess();
    else setThumb(previous);
  };

  const sendComment = async () => {
    if (!thumb || !comment.trim()) return;
    if (await send(thumb, comment.trim())) {
      setCommentSent(true);
      hapticSuccess();
    }
  };

  const thumbClass = (t: Thumb) =>
    cn(
      "flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border transition-colors",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
      thumb === t
        ? "border-plum-500 bg-plum-500 text-plum-50"
        : "border-ink-200 bg-card text-ink-600 hover:border-plum-300 hover:bg-plum-50",
    );

  return (
    <section aria-labelledby="helpful-title" className="no-print space-y-3 rounded-2xl border border-ink-200/70 bg-ink-50 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="helpful-title" className="text-sm font-semibold text-ink-800">
          Was this helpful?
        </h2>
        <div role="group" aria-label="Was this helpful?" className="flex gap-2">
          <button type="button" aria-label="Yes, helpful" aria-pressed={thumb === "up"} onClick={() => pick("up")} className={thumbClass("up")}>
            <ThumbsUp className="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" aria-label="No, not helpful" aria-pressed={thumb === "down"} onClick={() => pick("down")} className={thumbClass("down")}>
            <ThumbsDown className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {thumb && !commentSent && (
        <div className="space-y-2">
          <Textarea
            label="Anything to add? (optional)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            maxLength={500}
          />
          <Button size="sm" variant="secondary" loading={busy} onClick={sendComment} disabled={!comment.trim()}>
            Send
          </Button>
        </div>
      )}

      {thumb && commentSent && (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-sage-700">
          <Check className="h-4 w-4" aria-hidden="true" />
          Thank you, that helps.
        </p>
      )}
      <p role="status" aria-live="polite" className="min-h-0 text-xs font-medium text-danger empty:hidden">
        {error}
      </p>
    </section>
  );
}
