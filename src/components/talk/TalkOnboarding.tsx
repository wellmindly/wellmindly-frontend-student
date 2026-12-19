import React, { useId } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { Button, IconButton, Input } from "../ui";
import { AVATARS } from "./types";

interface TalkOnboardingScreenProps {
  /**
   * False when the student already has a nickname and avatar (they only still
   * owe the rules). Those are set once on the server, so the picker is hidden
   * and the save sends the acceptance alone.
   */
  needsIdentity: boolean;
  avatarInput: string;
  setAvatarInput: (av: string) => void;
  nicknameInput: string;
  setNicknameInput: (nick: string) => void;
  profileError: string;
  savingProfile: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onRollRandomIdentity: () => void;
}

/**
 * The one screen a new student sees before TalkMindly: what others see, what
 * the team sees, the house rules in three lines, and (when it is not set yet)
 * the nickname and avatar. "I understand" records the acceptance and the
 * identity in a single request.
 */
export function TalkOnboardingScreen({
  needsIdentity,
  avatarInput,
  setAvatarInput,
  nicknameInput,
  setNicknameInput,
  profileError,
  savingProfile,
  onSubmit,
  onRollRandomIdentity,
}: TalkOnboardingScreenProps) {
  const avatarGroupId = useId();

  return (
    <div className="mx-auto max-w-md pb-6 text-left animate-fade-in">
      <h2 className="font-display text-2xl font-semibold leading-tight text-ink-900">Before you join</h2>

      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-700">
        <li className="flex gap-2.5">
          <Dot />
          <span>
            <strong className="font-semibold text-ink-900">Other students see</strong> your nickname and avatar. Never your real name.
          </span>
        </li>
        <li className="flex gap-2.5">
          <Dot />
          <span>
            <strong className="font-semibold text-ink-900">Our team sees</strong> who wrote what. Notes that sound like a crisis are hidden for review. This is not an emergency service.
          </span>
        </li>
        <li className="flex gap-2.5">
          <Dot />
          <span>
            <strong className="font-semibold text-ink-900">Keep it kind.</strong> Strong language is blocked. A note you report is hidden for you while a moderator looks at it.
          </span>
        </li>
      </ul>

      <details className="group mt-2 rounded-xl border border-line bg-card">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3.5 text-sm font-semibold text-plum-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 [&::-webkit-details-marker]:hidden">
          Read the full rules
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-3 px-3.5 pb-3.5 text-sm leading-relaxed text-ink-700">
          <div>
            <h3 className="font-semibold text-ink-900">What other students see</h3>
            <p className="mt-0.5">Your nickname and avatar are shown, and nothing else. Your real name is never visible. Your nickname stays the same across every note you write so people recognise you.</p>
          </div>
          <div>
            <h3 className="font-semibold text-ink-900">What our team sees</h3>
            <p className="mt-0.5">Your notes are linked to your account, so staff can see who wrote what. If our safety check thinks a note describes a crisis, the note is hidden from the board and added to a queue for our team to review. That review is not instant, and this is not an emergency service.</p>
          </div>
          <div>
            <h3 className="font-semibold text-ink-900">How we keep it kind</h3>
            <p className="mt-0.5">Strong language is blocked before a note posts. If you report a note, it is hidden for you straight away while a moderator looks at it.</p>
          </div>
        </div>
      </details>

      <form onSubmit={onSubmit} className="mt-4 space-y-3">
        {needsIdentity && (
          <>
            <div>
              <h3 id={avatarGroupId} className="mb-2 text-sm font-semibold text-ink-800">Pick an avatar</h3>
              <div role="group" aria-labelledby={avatarGroupId} className="grid grid-cols-5 gap-1.5">
                {AVATARS.map((av) => (
                  <button
                    key={av.id}
                    type="button"
                    aria-pressed={avatarInput === av.id}
                    aria-label={av.name}
                    onClick={() => setAvatarInput(av.id)}
                    className={`flex h-11 w-full min-w-11 cursor-pointer items-center justify-center rounded-2xl border-2 text-2xl transition-colors hover:bg-ink-100 ${
                      avatarInput === av.id ? "border-plum-500 bg-plum-100" : "border-transparent bg-transparent"
                    }`}
                  >
                    <span aria-hidden="true">{av.emoji}</span>
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Your nickname"
              hint="We picked one for you. Don't use your real name or email. You can change your nickname later, but not your avatar."
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              placeholder="e.g. Quiet Panda"
              maxLength={24}
              required
              trailing={
                <IconButton
                  icon={<RefreshCw className="h-4 w-4" />}
                  label="Roll a random nickname"
                  onClick={onRollRandomIdentity}
                  size="sm"
                />
              }
            />
          </>
        )}

        <p role="status" aria-live="polite" className="empty:hidden text-xs font-medium text-danger">
          {profileError}
        </p>

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={savingProfile}
          loadingLabel="Saving…"
          disabled={needsIdentity && !nicknameInput.trim()}
        >
          I understand
        </Button>
      </form>
    </div>
  );
}

function Dot() {
  return <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-plum-400" />;
}
