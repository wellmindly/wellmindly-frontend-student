import { clearChat } from "../writemindly/chatStore";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ClipboardList, LogOut, Mail, Trash2 } from "lucide-react";
import { Avatar, useToast } from "../ui";
import { cn } from "../../lib/cn";
import { isNativeApp } from "../../lib/native";
import { SUPPORT_EMAIL } from "../../lib/support";
import { AI_CONSENT_KEY } from "../writemindly/types";
import { getConsent, hasAnalyticsConsent, openConsentPreferences, subscribeConsent } from "../../lib/analytics";
import { useDashboardAccount } from "./AccountContext";
import { NotificationSettings } from "./NotificationSettings";
import { StudyDetailsSettings } from "../study/StudyDetailsSettings";

interface ProfileTabProps {
  firstName: string;
  lastName: string;
  email: string;
  initials: string;
  onOpenResults: () => void;
  onSignOut: () => void;
}

function readAiConsent(): boolean {
  try {
    return localStorage.getItem(AI_CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
}

const rowBase =
  "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-plum-400";

export function ProfileTab({ firstName, lastName, email, initials, onOpenResults, onSignOut }: ProfileTabProps) {
  const { toast } = useToast();
  const { requestDeleteAccount } = useDashboardAccount();
  const fullName = `${firstName} ${lastName}`.trim();

  const [analyticsChosen, setAnalyticsChosen] = useState(() => getConsent() !== null);
  const [analyticsOn, setAnalyticsOn] = useState(() => hasAnalyticsConsent());
  useEffect(
    () =>
      subscribeConsent(() => {
        setAnalyticsChosen(getConsent() !== null);
        setAnalyticsOn(hasAnalyticsConsent());
      }),
    [],
  );

  const [aiOn, setAiOn] = useState(readAiConsent);
  const turnOffAi = () => {
    try {
      localStorage.removeItem(AI_CONSENT_KEY);
    } catch {
      // storage unavailable: nothing was stored, so there is nothing to clear
    }
    clearChat();
    setAiOn(false);
    toast("WriteMindly is off. We'll ask again before you use it.", { tone: "success" });
  };

  return (
    <div className="mx-auto max-w-xl space-y-5 pb-8 animate-fade-in">
      <header className="flex items-center gap-4 border-b border-ink-200/70 pb-4">
        <Avatar name={fullName} initials={initials} size="lg" />
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold leading-tight text-ink-900 sm:text-2xl">Profile</h2>
          <p className="mt-0.5 truncate text-sm font-semibold text-ink-800">{fullName}</p>
          <p className="truncate text-sm text-ink-500">{email}</p>
        </div>
      </header>

      <Group title="Yours">
        <button type="button" onClick={onOpenResults} className={cn(rowBase, "cursor-pointer hover:bg-paper")}>
          <ClipboardList className="h-5 w-5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="flex-1 font-semibold text-ink-900">My results</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-300" aria-hidden="true" />
        </button>
      </Group>

      <StudyDetailsSettings />

      <Group title="Notifications">
        <NotificationSettings />
      </Group>

      <Group title="Privacy choices">
        {/* The apps ship without analytics, so there is nothing to choose there. */}
        {!isNativeApp() && (
        <div className={rowBase}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink-900">Usage analytics</span>
            <span className="block text-xs text-ink-500">
              {analyticsChosen ? (analyticsOn ? "On" : "Off") : "Not chosen yet"}
            </span>
          </span>
          <button
            type="button"
            onClick={openConsentPreferences}
            className="min-h-11 shrink-0 cursor-pointer rounded-xl border border-ink-200 bg-card px-4 text-sm font-semibold text-ink-800 hover:bg-paper-2"
          >
            Change
          </button>
        </div>
        )}
        <div className={rowBase}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink-900">WriteMindly</span>
            <span className="block text-xs text-ink-500">
              {aiOn
                ? "You've allowed your messages to be sent to our AI provider."
                : "Off. We ask before your first message."}
            </span>
          </span>
          {aiOn && (
            <button
              type="button"
              onClick={turnOffAi}
              className="min-h-11 shrink-0 cursor-pointer rounded-xl border border-ink-200 bg-card px-4 text-sm font-semibold text-ink-800 hover:bg-paper-2"
            >
              Turn off
            </button>
          )}
        </div>
      </Group>

      <Group title="Help">
        <Link to="/resources" className={cn(rowBase, "hover:bg-paper")}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink-900">Student resources</span>
            <span className="block text-xs text-ink-500">Guides for heavy weeks, a safety plan, and where to get help.</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-300" aria-hidden="true" />
        </Link>
        <Link to="/crisis" className={cn(rowBase, "hover:bg-paper")}>
          <span className="flex-1 font-semibold text-ink-900">Helplines</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-300" aria-hidden="true" />
        </Link>
        {/* Opens the mail app (on Android and iOS too: the WebView hands mailto: to the system). */}
        <a href={`mailto:${SUPPORT_EMAIL}`} className={cn(rowBase, "hover:bg-paper")}>
          <Mail className="h-5 w-5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-ink-900">Contact support</span>
            <span className="block break-words text-xs text-ink-500">{SUPPORT_EMAIL}</span>
          </span>
        </a>
      </Group>

      <Group title="About">
        <Link to="/privacy" className={cn(rowBase, "hover:bg-paper")}>
          <span className="flex-1 font-semibold text-ink-900">Privacy policy</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-300" aria-hidden="true" />
        </Link>
        <Link to="/terms" className={cn(rowBase, "hover:bg-paper")}>
          <span className="flex-1 font-semibold text-ink-900">Terms</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-300" aria-hidden="true" />
        </Link>
      </Group>

      <Group title="Account">
        <button type="button" onClick={onSignOut} className={cn(rowBase, "cursor-pointer hover:bg-paper")}>
          <LogOut className="h-5 w-5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="flex-1 font-semibold text-ink-900">Sign out</span>
        </button>
        <button type="button" onClick={requestDeleteAccount} className={cn(rowBase, "cursor-pointer hover:bg-coral-50")}>
          <Trash2 className="h-5 w-5 shrink-0 text-coral-600" aria-hidden="true" />
          <span className="flex-1 font-semibold text-coral-700">Delete account and data</span>
        </button>
      </Group>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-ink-500">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-card">{children}</div>
    </section>
  );
}
