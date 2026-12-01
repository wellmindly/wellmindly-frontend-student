import { Link } from "react-router-dom";
import { moodByRating } from "../../../lib/mood";

/**
 * The one-line reflection for a logged mood, with a helplines link for 1-2.
 * Shared by the Home Today card and the trends view, so a check-in made from
 * either place gets the same words.
 */
export function MoodReflection({ rating, className = "" }: { rating: number; className?: string }) {
  const mood = moodByRating(rating);
  return (
    <div className={className}>
      <p className="text-sm leading-relaxed text-ink-600">{mood.affirmation.message}</p>
      {mood.rating <= 2 && (
        <Link
          to="/crisis"
          className="mt-2 inline-block text-sm font-semibold text-plum-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum"
        >
          See helplines
        </Link>
      )}
    </div>
  );
}
