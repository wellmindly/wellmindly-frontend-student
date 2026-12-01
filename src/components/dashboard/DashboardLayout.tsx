import { Link, useNavigate } from "react-router-dom";
import { startTransition, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  BrainCircuit,
  Menu,
  X,
  LogOut,
  Trash2,
  Heart,
  ClipboardList,
  Sparkles,
  MessageSquare,
  Calendar,
  LifeBuoy,
} from "lucide-react";
import type { ReactNode } from "react";
import { config } from "../../config";
import { cn } from "../../lib/cn";
import { spring, tween } from "../../lib/motion";
import { useKeyboardState } from "../../hooks/useKeyboardInset";
import { useScrollTopOnChange } from "../../lib/a11y";
import { Avatar, CrisisBanner, IconButton, PresenceSwap, useToast } from "../ui";
import { hapticTap, setStatusBarTheme, registerBackHandler, isNativeApp } from "../../lib/native";
import { openConsentPreferences } from "../../lib/analytics";
import logoPng from "../../assets/logo.png";
import { DeleteAccountFlow } from "./DeleteAccountFlow";

/* ============================================================================
   DashboardLayout
   ----------------------------------------------------------------------------
   One shell for every signed-in surface. The previous version forked into a
   separate hard-coded dark tree for TalkMindly (losing the nav entirely) and
   used h-screen/w-screen with four different greys. This unifies on the design
   system: every tab renders in the same light shell with the nav intact, and a
   persistent crisis banner is always reachable.
   ========================================================================= */

type FeatureId = "writemindly" | "talkmindly" | "sessionbooking";

interface MenuItem {
  id: string;
  label: string;
  /** Bottom-bar label. Five items share 375px, so the full name does not fit. */
  shortLabel?: string;
  icon: typeof LayoutDashboard;
}

// Full navigation - desktop sidebar + mobile drawer. Order is the IA priority.
const menuItems: MenuItem[] = [
  { id: "overview", label: "Home", icon: LayoutDashboard },
  { id: "checkin", label: "Check-in", icon: Heart },
  { id: "assessments", label: "My results", icon: ClipboardList },
  { id: "discover", label: "Explore quizzes", shortLabel: "Quizzes", icon: BrainCircuit },
  { id: "writemindly", label: "WriteMindly AI", shortLabel: "AI Bot", icon: Sparkles },
  { id: "talkmindly", label: "TalkMindly", shortLabel: "Talk", icon: MessageSquare },
  { id: "sessionbooking", label: "Book a session", shortLabel: "Sessions", icon: Calendar },
];

// The five that live on the mobile bottom bar; the rest live in the drawer.
// Booking is a primary destination and belongs here; Check-in gave up the slot
// because it is one tap from Home and stays in the drawer and sidebar.
const bottomNavIds = ["overview", "discover", "writemindly", "talkmindly", "sessionbooking"];

interface DashboardLayoutProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  firstName: string;
  lastName: string;
  email: string;
  initials: string;
  logout: () => void;
  onLogoClick: () => void;
  onComingSoonClick?: (feature: FeatureId) => void;
  /** A test or check-in question flow is open: on phones it takes the whole screen (no header, helpline strip or tab bar - the flow has its own bar, with Help). */
  testMode?: boolean;
  children: ReactNode;
}

export function DashboardLayout(props: DashboardLayoutProps) {
  const { activeTab, setActiveTab, onComingSoonClick, children } = props;
  const testMode = !!props.testMode;
  const navigate = useNavigate();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const { toast } = useToast();

  // WriteMindly is a focused chat. On phones it takes the whole screen (no app
  // header, crisis strip or tab bar - the chat has its own bar and a Helplines
  // entry), and the page itself never scrolls: only the transcript does.
  const chatMode = activeTab === "writemindly";
  const keyboard = useKeyboardState(chatMode);

  // The route change and the sign-out must land in the same render. React
  // Router navigates inside a transition, so a plain logout() (an urgent
  // update) committed first and ProtectedRoute bounced the student to
  // /login?redirect=/dashboard... - asking them to sign back in to the account
  // they had just deleted. One transition commits both together.
  const finishDeletedSession = () => {
    setShowDeleteConfirm(false);
    startTransition(() => {
      navigate('/', { replace: true });
      props.logout();
    });
  };

  const handleAccountDeleted = () => {
    finishDeletedSession();
    toast('Your account and data have been deleted.', { tone: 'success' });
  };

  // Switching tabs is a navigation even though the URL barely changes, so it
  // starts at the top like one.
  useScrollTopOnChange(activeTab);

  // Let the cookie bar step aside (phones only) while a test is open; it comes
  // back when the student leaves, and never covers the Next / See results bar.
  useEffect(() => {
    if (!testMode) return;
    const root = document.documentElement;
    root.dataset.testMode = "true";
    return () => {
      delete root.dataset.testMode;
    };
  }, [testMode]);
  // Tell the rest of the app (cookie bar) where the bottom nav is.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.bottomNav = chatMode || testMode ? "hidden-phone" : "shown";
    return () => {
      delete root.dataset.bottomNav;
    };
  }, [chatMode, testMode]);

  // Keep the native status bar icons dark to match the light app shell. No-op
  // on web.
  useEffect(() => {
    setStatusBarTheme("light");
    return () => setStatusBarTheme("light");
  }, []);

  // Android hardware back closes the drawer first. Tab navigation already lives
  // in the SPA history, so the global handler's history.back() covers those;
  // here we only intercept the one thing that is pure state.
  useEffect(() => {
    return registerBackHandler(() => {
      if (props.mobileMenuOpen) {
        props.setMobileMenuOpen(false);
        return true;
      }
      return false;
    });
  }, [props.mobileMenuOpen, props]);

  const isComingSoon = (id: string) => id === "writemindly" && !config.enableWriteMindly;

  const handleNav = (id: string, alsoCloseDrawer = false) => {
    hapticTap();
    if (isComingSoon(id)) {
      onComingSoonClick?.(id as FeatureId);
    } else {
      setActiveTab(id);
    }
    if (alsoCloseDrawer) props.setMobileMenuOpen(false);
  };

  /* ------------------------------------------------------------- normal shell */
  return (
    <div className={cn("flex bg-paper text-ink-800", chatMode ? "h-dvh overflow-hidden" : "min-h-dvh", testMode && "max-md:h-dvh max-md:overflow-hidden")}>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 z-[var(--z-raised)] hidden h-dvh w-72 shrink-0 flex-col border-r border-ink-200/60 bg-card lg:flex">
        <button
          type="button"
          onClick={props.onLogoClick}
          className="flex h-20 shrink-0 cursor-pointer items-center border-b border-ink-100 px-8 transition-opacity hover:opacity-90"
        >
          <img src={logoPng} alt="WellMindly - home" className="block h-8 w-auto" />
        </button>

        <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-6" aria-label="Dashboard sections">
          {menuItems.map((item) => (
            <NavLink
              key={item.id}
              item={item}
              active={activeTab === item.id}
              comingSoon={isComingSoon(item.id)}
              onClick={() => handleNav(item.id)}
              layoutId="sidebarActive"
            />
          ))}
        </nav>

        <div className="shrink-0 border-t border-ink-100 p-4">
          <div className="flex items-center gap-3 rounded-2xl p-2">
            <Avatar name={`${props.firstName} ${props.lastName}`} initials={props.initials} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink-900">
                {props.firstName} {props.lastName}
              </p>
              <p className="truncate text-xs text-ink-500">{props.email}</p>
            </div>
          </div>
          {isNativeApp() && (
            <button
              type="button"
              onClick={openConsentPreferences}
              className="mt-1 flex min-h-11 w-full items-center justify-center py-1 text-2xs font-medium text-ink-600 hover:text-plum-600 transition-colors"
            >
              Analytics choice
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowDeleteConfirm(true)}
            className="mt-1 flex w-full items-center justify-center gap-1.5 py-1 text-2xs font-medium text-coral hover:text-coral/80 transition-colors"
          >
            <Trash2 className="h-3 w-3" /> Delete account & data
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {props.mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={tween.fast}
              onClick={() => props.setMobileMenuOpen(false)}
              className="fixed inset-0 z-[var(--z-overlay)] bg-ink-900/45 backdrop-blur-[2px] lg:hidden"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={spring.soft}
              className="fixed inset-y-0 left-0 z-[var(--z-overlay)] flex w-[82%] max-w-xs flex-col bg-card shadow-2xl lg:hidden"
              aria-label="Menu"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-ink-100 px-5 pt-safe pb-4">
                <button
                  type="button"
                  onClick={() => {
                    props.onLogoClick();
                    props.setMobileMenuOpen(false);
                  }}
                  className="flex cursor-pointer items-center transition-opacity hover:opacity-90"
                >
                  <img src={logoPng} alt="WellMindly - home" className="block h-8 w-auto" />
                </button>
                <IconButton
                  label="Close menu"
                  size="sm"
                  variant="ghost"
                  icon={<X />}
                  onClick={() => props.setMobileMenuOpen(false)}
                />
              </div>

              <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-5" aria-label="Dashboard sections">
                {menuItems.map((item) => (
                  <NavLink
                    key={item.id}
                    item={item}
                    active={activeTab === item.id}
                    comingSoon={isComingSoon(item.id)}
                    onClick={() => handleNav(item.id, true)}
                    layoutId="drawerActive"
                  />
                ))}
              </nav>

              <div className="shrink-0 border-t border-ink-100 px-5 pt-4 pb-[calc(1rem+var(--safe-area-bottom))]">
                <div className="mb-3 flex items-center gap-3">
                  <Avatar name={`${props.firstName} ${props.lastName}`} initials={props.initials} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink-900">
                      {props.firstName} {props.lastName}
                    </p>
                    <p className="truncate text-xs text-ink-500">{props.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={props.logout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 transition-colors hover:bg-ink-50"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
                {isNativeApp() && (
                  <button
                    type="button"
                    onClick={() => {
                      props.setMobileMenuOpen(false);
                      openConsentPreferences();
                    }}
                    className="mt-2 flex min-h-11 w-full items-center justify-center py-1 text-xs font-medium text-ink-600 hover:text-plum-600 transition-colors"
                  >
                    Analytics choice
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    props.setMobileMenuOpen(false);
                    setShowDeleteConfirm(true);
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 py-1 text-2xs font-medium text-coral hover:text-coral/80 transition-colors"
                >
                  <Trash2 className="h-3 w-3" /> Delete account & data
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main column */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {/* One sticky block, so the helpline strip (tablet/desktop) and the header
            stay in view while the page scrolls; a one-tap route to /crisis is
            always on screen. Phones get the Help pill in the header instead. */}
        <div className="sticky top-0 z-[var(--z-sticky)] shrink-0">
        {/* Crisis banner - always reachable, calm not alarming */}
        <CrisisBanner
          onAction={() => navigate("/crisis")}
          // Phones get a slim Help link in the header instead (a full-width red
          // strip cost a tenth of the screen on every tab).
          className="pt-safe max-md:hidden"
        />

        {/* Top bar */}
        <header
          className={cn(
            "flex min-h-12 shrink-0 items-center justify-between border-b border-ink-200/50 bg-card/85 px-3 backdrop-blur-md max-md:pt-safe md:h-20 md:min-h-16 md:px-8",
            (chatMode || testMode) && "max-md:hidden",
          )}
        >
          <div className="flex items-center gap-2 lg:hidden">
            <IconButton
              label="Open menu"
              size="sm"
              variant="ghost"
              icon={<Menu />}
              onClick={() => {
                hapticTap();
                props.setMobileMenuOpen(true);
              }}
              className="-ml-1"
            />
            <button
              type="button"
              onClick={props.onLogoClick}
              // The logo image is 24px tall, so the button needs its own
              // vertical padding to reach the 44px target - see ui/Logo.tsx,
              // which solves the same problem for the public header/footer.
              className={cn(
                "flex min-h-11 cursor-pointer items-center rounded-lg transition-opacity hover:opacity-85",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
              )}
            >
              <img src={logoPng} alt="WellMindly - home" className="block h-6 w-auto" />
            </button>
          </div>

          {/* Always-visible one-tap route to helplines on phones. */}
          <Link
            to="/crisis"
            onClick={() => hapticTap()}
            aria-label="Help: crisis helplines"
            className={cn(
              "ml-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 md:hidden",
              "border border-coral-200 bg-coral-50 text-sm font-semibold text-coral-800",
              "transition-colors hover:bg-coral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500",
            )}
          >
            <LifeBuoy className="h-4 w-4" aria-hidden="true" />
            Help
          </Link>

          <button
            type="button"
            onClick={props.logout}
            className={cn(
              "ml-2 hidden items-center gap-2 rounded-full md:ml-auto border border-ink-200 bg-card px-5 py-2.5",
              "text-sm font-semibold text-ink-700 transition-colors hover:border-ink-300 hover:bg-ink-50",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400 sm:flex",
            )}
          >
            Sign out
            <LogOut className="h-4 w-4 text-ink-400" />
          </button>
        </header>
        </div>

        {/* Scroll area */}
        <main
          className={cn(
            "relative flex-1",
            // pb-nav is an unlayered class, so it would beat max-md:p-0; keep it off the chat.
            chatMode
              ? "flex min-h-0 flex-col p-0 max-md:pb-[var(--consent-h)] md:px-6 md:pb-[calc(var(--bottom-nav-height)+var(--safe-area-bottom)+var(--consent-h))] md:pt-4 lg:px-10 lg:pb-[calc(1.5rem+var(--consent-h))]"
              : testMode
                ? // Phones: a flex column with no padding, so the flow owns the whole screen.
                  "max-md:flex max-md:min-h-0 max-md:flex-col md:px-6 md:py-6 md:pb-[calc(var(--bottom-nav-height)+var(--safe-area-bottom)+1rem+var(--consent-h))] lg:px-10 lg:py-8 lg:pb-[calc(2.5rem+var(--consent-h))]"
                : "px-4 py-4 pb-nav sm:px-6 sm:py-6 lg:px-10 lg:py-8 lg:pb-[calc(2.5rem+var(--consent-h))]",
          )}
          // iOS Safari draws the keyboard over the page. Lift the chat above it.
          style={chatMode && keyboard.inset > 0 ? { paddingBottom: keyboard.inset } : undefined}
        >
          <h1 className="sr-only">
            {menuItems.find((m) => m.id === activeTab)?.label ?? "Dashboard"}
          </h1>
          <div
            className={cn(
              "mx-auto max-w-6xl",
              chatMode && "flex min-h-0 w-full flex-1 flex-col",
              testMode && "max-md:flex max-md:min-h-0 max-md:w-full max-md:flex-1 max-md:flex-col",
            )}
          >
            <PresenceSwap>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={tween.base}
                className={chatMode ? "flex min-h-0 flex-1 flex-col" : testMode ? "max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col" : undefined}
              >
                {children}
              </motion.div>
            </PresenceSwap>
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Primary"
        className={cn(
          "fixed inset-x-0 bottom-0 z-[var(--z-nav)] flex items-stretch justify-around border-t border-ink-200/70 bg-card/95 px-1 pb-[calc(0.375rem+var(--safe-area-bottom))] pt-1.5 backdrop-blur-md lg:hidden",
          chatMode && (keyboard.open ? "hidden" : "max-md:hidden"),
          testMode && "max-md:hidden",
        )}
      >
        {menuItems
          .filter((item) => bottomNavIds.includes(item.id))
          .map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? "page" : undefined}
                aria-label={item.label}
                className={cn(
                  "active-press relative flex min-h-12 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-none bg-transparent px-0.5 py-1",
                  isActive ? "text-plum-700" : "text-ink-400",
                )}
              >
                <span className="relative flex items-center justify-center p-1.5">
                  {isActive && (
                    <motion.span
                      layoutId="bottomNavActive"
                      transition={spring.snappy}
                      className="absolute inset-0 rounded-xl bg-plum-100"
                    />
                  )}
                  <Icon className={cn("relative h-5 w-5", isActive && "scale-110")} />
                </span>
                {/* One line, always: a wrapping label made the bar uneven and pushed
                    the icons out of alignment across the five items. */}
                <span className="w-full truncate text-center text-2xs font-semibold leading-none">
                  {item.shortLabel ?? item.label}
                </span>
              </button>
            );
          })}
      </nav>

      {/* Delete Account Confirmation Sheet */}
      <DeleteAccountFlow
        open={showDeleteConfirm}
        email={props.email}
        onClose={() => setShowDeleteConfirm(false)}
        onDeleted={handleAccountDeleted}
      />
    </div>
  );
}

/* ----------------------------------------------------------------- NavLink */

function NavLink({
  item,
  active,
  comingSoon,
  onClick,
  layoutId,
}: {
  item: MenuItem;
  active: boolean;
  comingSoon: boolean;
  onClick: () => void;
  layoutId: string;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex w-full items-center gap-3.5 rounded-2xl px-4 py-3 text-left text-sm font-semibold",
        "cursor-pointer border-none bg-transparent transition-colors duration-200",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-400",
        active ? "text-plum-800" : "text-ink-500 hover:text-ink-900",
      )}
    >
      {active && (
        <motion.span
          layoutId={layoutId}
          transition={spring.snappy}
          className="absolute inset-0 rounded-2xl bg-plum-100"
        />
      )}
      <Icon
        className={cn(
          "relative h-5 w-5 shrink-0 transition-colors",
          active ? "text-plum-600" : "text-ink-400 group-hover:text-ink-600",
        )}
      />
      <span className="relative flex-1">{item.label}</span>
      {comingSoon && (
        <span className="relative rounded-full bg-plum-100 px-2 py-0.5 text-2xs font-bold text-plum-700">
          Soon
        </span>
      )}
    </button>
  );
}
