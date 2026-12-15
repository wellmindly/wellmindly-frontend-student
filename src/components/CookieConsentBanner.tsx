import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Shield, Cookie, X, SlidersHorizontal } from 'lucide-react';
import {
  getConsent,
  saveConsent,
  acceptAllConsent,
  allowNativeAnalytics,
  rejectAllConsent,
  type ConsentRecord,
} from '../lib/analytics';
import { isNativeApp } from '../lib/native';

export function CookieConsentBanner() {
  const [, setConsent] = useState<ConsentRecord | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [marketingEnabled, setMarketingEnabled] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const bannerRef = useRef<HTMLElement | null>(null);
  const { pathname } = useLocation();
  const onCrisisPage = pathname === '/crisis' || pathname.startsWith('/crisis/');
  // Auth pages carry the helpline strip and a sign-in button near the bottom on a
  // phone; the banner must not sit on top of either.
  const needsClearance = onCrisisPage || pathname === '/login' || pathname === '/register';
  const bannerVisible = showBanner && !showModal;
  const onDashboard = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  // Signed-in screens have a fixed bottom nav on phones. The banner docks above
  // it (--dock-offset is the nav + safe area, set in index.css) instead of
  // covering it, and below it the page reserves the banner's height (--consent-h).
  const placement = onDashboard
    ? 'bottom-[calc(var(--dock-offset)+0.5rem)] lg:bottom-4'
    : 'bottom-[calc(0.75rem+var(--safe-area-bottom))] max-[360px]:bottom-[calc(0.5rem+var(--safe-area-bottom))] sm:bottom-4';

  // On the crisis page the banner must never sit on top of helplines. It stays
  // fixed to the bottom, and the page gets bottom padding equal to its height
  // so the last content can always scroll clear of it.
  useEffect(() => {
    const el = bannerRef.current;
    if (!needsClearance || !bannerVisible || !el) return;
    const apply = () => {
      document.body.style.paddingBottom = `${Math.ceil(el.getBoundingClientRect().height) + 24}px`;
    };
    apply();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      document.body.style.paddingBottom = '';
    };
  }, [needsClearance, bannerVisible]);

  useEffect(() => {
    const el = bannerRef.current;
    if (!onDashboard || !bannerVisible || !el) return;
    const root = document.documentElement;
    const apply = () => {
      root.style.setProperty('--consent-h', `${Math.ceil(el.getBoundingClientRect().height) + 16}px`);
    };
    apply();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty('--consent-h');
    };
  }, [onDashboard, bannerVisible]);

  useEffect(() => {
    if (isNativeApp()) {
      // Opt-in, same as the web: nothing is collected until the student answers.
      setShowBanner(!getConsent());
      const reopen = () => setShowBanner(true);
      window.addEventListener('wellmindly_open_consent_preferences', reopen);
      return () => window.removeEventListener('wellmindly_open_consent_preferences', reopen);
    }

    const existing = getConsent();
    if (existing) {
      setConsent(existing);
      setAnalyticsEnabled(existing.categories.analytics);
      setMarketingEnabled(existing.categories.marketing || false);
      setShowBanner(false);
    } else {
      setShowBanner(true);
    }

    const handleOpenPreferences = () => {
      const current = getConsent();
      if (current) {
        setAnalyticsEnabled(current.categories.analytics);
        setMarketingEnabled(current.categories.marketing || false);
      } else {
        setAnalyticsEnabled(false);
        setMarketingEnabled(false);
      }
      setShowModal(true);
    };

    window.addEventListener('wellmindly_open_consent_preferences', handleOpenPreferences);
    return () => {
      window.removeEventListener('wellmindly_open_consent_preferences', handleOpenPreferences);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showModal) {
        // Handled: the Android back button (closeTopOverlay) sends an Escape and
        // only stops there if it was prevented; otherwise back also navigated.
        e.preventDefault();
        setShowModal(false);
        triggerRef.current?.focus();
      }
    };

    if (showModal) {
      window.addEventListener('keydown', handleKeyDown);
      modalRef.current?.focus();
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showModal]);

  const handleAcceptAll = () => {
    const rec = acceptAllConsent();
    setConsent(rec);
    setShowBanner(false);
    setShowModal(false);
  };

  const handleRejectAll = () => {
    const rec = rejectAllConsent();
    setConsent(rec);
    setShowBanner(false);
    setShowModal(false);
  };

  const handleSavePreferences = () => {
    const rec = saveConsent('customized', {
      analytics: analyticsEnabled,
      marketing: marketingEnabled,
    });
    setConsent(rec);
    setShowBanner(false);
    setShowModal(false);
  };

  if (isNativeApp()) {
    if (!showBanner) return null;
    const answer = (allow: boolean) => {
      setConsent(allow ? allowNativeAnalytics() : rejectAllConsent());
      setShowBanner(false);
    };
    // Fixed to the bottom and non-blocking, so /crisis stays reachable; the
    // padding effect above keeps the last helpline clear of it.
    return (
      <aside
        ref={bannerRef}
        role="region"
        aria-label="Usage analytics choice"
        className={`fixed ${placement} left-3 right-3 z-50 mx-auto max-w-md [html[data-test-mode]_&]:max-md:hidden`}
      >
        <div className="rounded-2xl border border-ink-200/70 bg-card/95 p-4 shadow-xl backdrop-blur-md">
          <h2 className="text-sm font-semibold text-ink-900">Help improve WellMindly?</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-600">
            We use anonymous usage analytics. You can change this any time in Settings.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => answer(false)}
              className="min-h-11 rounded-xl border border-ink-300 bg-card px-3 py-2 text-sm font-semibold text-ink-800 transition hover:bg-paper-2 cursor-pointer"
            >
              No thanks
            </button>
            <button
              type="button"
              onClick={() => answer(true)}
              className="min-h-11 rounded-xl border border-ink-300 bg-card px-3 py-2 text-sm font-semibold text-ink-800 transition hover:bg-paper-2 cursor-pointer"
            >
              Allow
            </button>
          </div>
        </div>
      </aside>
    );
  }

  return (
    <>
      {showBanner && !showModal && (
        <aside
          ref={bannerRef}
          role="region"
          aria-label="Cookie and Privacy Consent"
          className={`fixed ${placement} left-3 right-3 z-50 mx-auto max-w-4xl sm:left-4 sm:right-4 [html[data-test-mode]_&]:max-md:hidden`}
        >
          {/* Compact on phones: it used to cover about half the screen and the
              dashboard's bottom nav. Full wording lives in "Customize". */}
          <div
            className={`rounded-2xl border border-ink-200/70 bg-card/95 shadow-xl backdrop-blur-md sm:p-5 ${onDashboard ? 'p-2' : 'p-3 max-[360px]:p-2'}`}
          >
            <div className="flex flex-col gap-2 sm:gap-3 md:flex-row md:items-center md:justify-between md:gap-6">
              <div className="flex items-start gap-3">
                <Cookie className="mt-0.5 hidden h-5 w-5 shrink-0 text-plum sm:block" aria-hidden="true" />
                <div className="sm:space-y-1">
                  <h2 className="sr-only text-sm font-semibold text-ink-900 sm:not-sr-only">Cookies</h2>
                  <p className="text-xs leading-relaxed text-ink-600 max-w-2xl max-[360px]:leading-snug">
                    <span className="sm:hidden">Cookies keep you signed in. Analytics is optional.</span>
                    <span className="hidden sm:inline">Essential cookies keep you signed in. Optional analytics are anonymous and never include your moods, journal or answers.</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 max-[360px]:gap-1 sm:gap-2 md:flex md:shrink-0 md:items-center">
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="min-h-11 min-w-0 whitespace-nowrap rounded-xl px-3 py-2 text-xs max-[360px]:px-1.5 font-semibold text-ink-700 transition hover:bg-paper-2 cursor-pointer"
                >
                  <span className="flex items-center justify-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Options
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleRejectAll}
                  className="min-h-11 min-w-0 whitespace-nowrap rounded-xl border border-ink-300 bg-card px-3 py-2 text-xs max-[360px]:px-1.5 font-semibold text-ink-800 transition hover:bg-paper-2 cursor-pointer"
                >
                  Essentials
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="min-h-11 min-w-0 whitespace-nowrap rounded-xl border border-ink-300 bg-card px-3 py-2 text-xs max-[360px]:px-1.5 font-semibold text-ink-800 transition hover:bg-paper-2 cursor-pointer"
                >
                  Accept all
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-cookie-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink-900/60 backdrop-blur-sm"
        >
          <div
            ref={modalRef}
            tabIndex={-1}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto overscroll-contain rounded-2xl border border-ink-200 bg-card p-6 shadow-2xl focus:outline-0"
          >
            <div className="flex items-center justify-between border-b border-ink-100 pb-4">
              <div className="flex items-center gap-2.5">
                <Shield className="h-5 w-5 text-plum-600" />
                <h3 id="student-cookie-modal-title" className="text-base font-bold text-ink-900">
                  WellMindly Privacy Preferences
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close preferences"
                className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-400 hover:bg-ink-100 hover:text-ink-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 py-4 text-xs">
              <div className="rounded-xl border border-ink-200/80 bg-ink-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink-900">Strictly Necessary Cookies</span>
                  <span className="rounded-full bg-sage-100 px-2 py-0.5 text-2xs font-bold text-sage-800">
                    Always Active
                  </span>
                </div>
                <p className="mt-1 text-ink-600">
                  Required for account authentication, secure session tokens, and essential page navigation.
                </p>
              </div>

              <div className="rounded-xl border border-ink-200/80 bg-ink-50/60 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-ink-900">Performance &amp; Analytics (GA4)</span>
                    <p className="mt-0.5 text-ink-600">
                      Anonymous aggregate metrics for pageviews and feature performance.
                    </p>
                  </div>
                  <label className="relative ml-4 inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={analyticsEnabled}
                      onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                      className="sr-only peer"
                      aria-label="Enable analytics cookies"
                    />
                    <div className="w-10 h-6 bg-ink-300 peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-plum-600 peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-card after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-card after:border-ink-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-plum-600"></div>
                  </label>
                </div>
                <div className="mt-2 text-2xs text-ink-500 border-t border-ink-200/60 pt-2">
                  ✓ Mood ratings dropped &bull; ✓ Zero clinical assessment data collected
                </div>
              </div>

              <div className="rounded-xl border border-ink-200/80 bg-ink-50/60 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-ink-900">Personalization &amp; Campaign Attribution</span>
                    <p className="mt-0.5 text-ink-600">
                      Allows measuring acquisition campaigns and ad signals (Consent Mode v2).
                    </p>
                  </div>
                  <label className="relative ml-4 inline-flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={marketingEnabled}
                      onChange={(e) => setMarketingEnabled(e.target.checked)}
                      className="sr-only peer"
                      aria-label="Enable marketing cookies"
                    />
                    <div className="w-10 h-6 bg-ink-300 peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-plum-600 peer-focus-visible:ring-offset-2 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-card after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-card after:border-ink-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-plum-600"></div>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
              {/* In-app route, not an absolute wellmindly.com URL: the policy is
                  part of this app, and an external link leaves the page. */}
              <Link
                to="/privacy"
                onClick={() => setShowModal(false)}
                className="inline-flex min-h-11 items-center text-xs font-medium text-plum-600 hover:underline"
              >
                Privacy Notice
              </Link>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRejectAll}
                  className="min-h-11 rounded-xl border border-ink-200 px-3.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:bg-ink-50 cursor-pointer"
                >
                  Reject Optional
                </button>
                <button
                  type="button"
                  onClick={handleSavePreferences}
                  className="min-h-11 rounded-xl bg-plum-600 px-4 py-1.5 text-xs font-semibold text-plum-50 shadow-sm transition hover:bg-plum-700 cursor-pointer"
                >
                  Save Choices
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
