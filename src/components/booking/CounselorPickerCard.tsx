import { useState, useEffect } from "react";
import { Check, Star } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatRating } from "../../lib/format";
import type { Counselor } from "./types";

/* ============================================================================
   CounselorPickerCard
   ----------------------------------------------------------------------------
   Step two of booking. Deliberately thin: photo, name, and whether they are the
   one you picked. The old card carried credentials, a rating, every
   specialization badge and a three-line bio, which is why ten counselors meant
   scrolling past a wall of text before you could get to a time.

   The detail lives one tap away in the modal instead of all of it up front.
   ========================================================================= */

export interface CounselorPickerCardProps {
  counselor: Counselor;
  selected: boolean;
  onOpenDetails: (counselor: Counselor) => void;
}

export function CounselorPickerCard({
  counselor,
  selected,
  onOpenDetails,
}: CounselorPickerCardProps) {
  const initial = counselor.name.trim()[0]?.toUpperCase() ?? "?";
  const apiOrigin = (import.meta.env.VITE_API_URL || (import.meta.env.PROD ? 'https://api.wellmindly.com' : 'http://localhost:5000')).replace(/\/api\/?$/, '');

  const [avatarSrc, setAvatarSrc] = useState<string | null>(() => {
    if (!counselor.avatarUrl) return null;
    if (counselor.avatarUrl.startsWith('/api/')) return encodeURI(`${apiOrigin}${counselor.avatarUrl}`);
    return encodeURI(counselor.avatarUrl);
  });

  useEffect(() => {
    if (!counselor.avatarUrl) {
      setAvatarSrc(null);
    } else if (counselor.avatarUrl.startsWith('/api/')) {
      setAvatarSrc(encodeURI(`${apiOrigin}${counselor.avatarUrl}`));
    } else {
      setAvatarSrc(encodeURI(counselor.avatarUrl));
    }
  }, [counselor.avatarUrl, apiOrigin]);

  const handleImgError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (avatarSrc && avatarSrc.includes('.amazonaws.com/')) {
      let key = avatarSrc.split('.amazonaws.com/')[1]?.split('?')[0];
      if (key?.startsWith('wellmindly-assets/')) {
        key = key.replace(/^wellmindly-assets\//, '');
      }
      if (key) {
        const proxyUrl = encodeURI(`${apiOrigin}/api/v1/counselors/assets/${key}`);
        if (proxyUrl !== avatarSrc) {
          setAvatarSrc(proxyUrl);
          return;
        }
      }
    }
    e.currentTarget.style.display = 'none';
  };

  return (
    <button
      type="button"
      onClick={() => onOpenDetails(counselor)}
      className={cn(
        "group relative flex w-full flex-col items-center gap-3 rounded-3xl border bg-card p-4 text-center",
        "transition-[border-color,box-shadow,transform] duration-200 cursor-pointer",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
        "hover:-translate-y-0.5 hover:shadow-lg motion-reduce:hover:translate-y-0",
        selected
          ? "border-plum-500 shadow-md ring-2 ring-plum-200"
          : "border-ink-200/80 shadow-sm hover:border-plum-200",
      )}
    >
      {selected && (
        <span
          aria-hidden="true"
          className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-plum-600 text-plum-50 shadow-sm"
        >
          <Check className="h-3.5 w-3.5" />
        </span>
      )}

      <span className="relative block h-20 w-20 overflow-hidden rounded-full bg-plum-100 sm:h-24 sm:w-24">
        {avatarSrc ? (
          <img
            src={avatarSrc}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
            onError={handleImgError}
          />
        ) : null}
        <span className={cn("absolute inset-0 flex h-full w-full items-center justify-center font-display text-2xl font-semibold text-plum-700", avatarSrc && "-z-10")}>
          {initial}
        </span>
      </span>

      <span className="block min-w-0 w-full">
        <span className="block truncate text-sm font-semibold text-ink-900">{counselor.name}</span>
        {/* The card's job is to open the details modal, so the state has to reach a
            screen reader some other way than a pressed-button role. */}
        {selected && <span className="sr-only">Selected. </span>}
        {formatRating(counselor.averageRating) ? (
          <span className="mt-0.5 inline-flex items-center gap-1 text-2xs font-bold text-gold-800">
            <Star className="h-3 w-3 fill-gold-400 text-gold-500" aria-hidden="true" />
            {formatRating(counselor.averageRating)}
            {counselor.totalReviews > 0 && (
              <span className="font-normal text-ink-500">({counselor.totalReviews})</span>
            )}
          </span>
        ) : (
          <span className="mt-0.5 inline-flex text-2xs font-bold text-sage-700">New</span>
        )}
      </span>
    </button>
  );
}
