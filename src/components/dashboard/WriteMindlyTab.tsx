import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ConfirmSheet } from "../ui";
import { useKeyboardState } from "../../hooks/useKeyboardInset";
import { ChatHeader } from "../writemindly/ChatHeader";
import { Composer } from "../writemindly/Composer";
import { ConsentScreen } from "../writemindly/ConsentScreen";
import { MessageList } from "../writemindly/MessageList";
import { OptionsSheet } from "../writemindly/OptionsSheet";
import { useChatSession } from "../writemindly/useChatSession";

export { CrisisHelplineCard } from "../writemindly/CrisisHelplineCard";

/** Below this the hint appears above the composer. */
const LOW_QUOTA_PERCENT = 20;

/**
 * WriteMindly, the AI chat. On phones it is a focused full-screen view (the
 * dashboard hides its own header and tab bar for it); on tablet and desktop it
 * is a centred column inside the dashboard.
 */
export function WriteMindlyTab({ onBack }: { onBack?: () => void }) {
  const chat = useChatSession();
  const { open: keyboardOpen } = useKeyboardState();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const justAllowed = useRef(false);

  // After "Allow" the button the student pressed disappears. Move focus to the
  // conversation (not the field, which would pop the keyboard open uninvited).
  useEffect(() => {
    if (chat.aiConsent && justAllowed.current) {
      justAllowed.current = false;
      logRef.current?.focus({ preventScroll: true });
    }
  }, [chat.aiConsent]);

  if (!chat.aiConsent) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <ChatHeader onBack={onBack} />
        <ConsentScreen
          declined={chat.consentDeclined}
          hasPending={chat.hasPending}
          onAllow={() => {
            justAllowed.current = true;
            chat.allowAi();
          }}
          onDecline={chat.declineAi}
          onReview={() => chat.setConsentDeclined(false)}
        />
      </div>
    );
  }

  const out = chat.remainingPercent <= 0;
  const low = !out && chat.remainingPercent <= LOW_QUOTA_PERCENT;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChatHeader onBack={onBack} onMenu={() => setMenuOpen(true)} />

      <MessageList
        ref={logRef}
        messages={chat.messages}
        isLoading={chat.isLoading}
        returning={chat.returning}
        onStarter={(prompt) => chat.send(prompt)}
        hideStarters={out}
        onRetry={chat.retry}
      />

      <Composer
        onSend={(text) => chat.send(text)}
        sending={chat.isLoading}
        keyboardOpen={keyboardOpen}
        restore={chat.restore}
        notice={
          out ? (
            <div role="status" className="mb-2 rounded-2xl bg-gold-50 px-3 py-2.5 text-center text-sm text-gold-800">
              <p className="font-medium">
                You&rsquo;ve used all of today&rsquo;s messages. Your full allowance is back tomorrow. If you need to say something that can&rsquo;t wait, you can still write it here.
              </p>
              <p className="mt-1">
                If things feel heavy in the meantime, there are people you can talk to right now.{" "}
                <Link to="/crisis" className="font-semibold underline underline-offset-2">
                  See helplines near you
                </Link>
              </p>
            </div>
          ) : low ? (
            <p role="status" className="mb-2 text-center text-sm text-ink-600">
              About {chat.remainingPercent}% of today&rsquo;s messages left
            </p>
          ) : undefined
        }
      />

      <OptionsSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        remainingPercent={chat.remainingPercent}
        onNewChat={() => {
          setMenuOpen(false);
          setConfirmOpen(true);
        }}
      />
      <ConfirmSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          chat.startNewChat();
        }}
        title="Start a new chat?"
        description="This clears the conversation from your screen and starts a fresh one. It does not delete the daily message count, and it does not give you more messages for today."
        confirmLabel="Start new chat"
        destructive
      />
    </div>
  );
}
