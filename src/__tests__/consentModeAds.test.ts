import { describe, it, expect, beforeEach } from 'vitest';
import {
  initAnalytics,
  resetAnalyticsState,
  acceptAllConsent,
  saveConsent,
  rejectAllConsent,
  updateGa4Consent,
} from '../lib/analytics';

/* Consent Mode: only analytics_storage follows the student's choice. The ad
   signals stay denied even after "Accept all", because WellMindly runs no ads
   or remarketing (the "marketing" category has nothing to switch on). */

const AD_KEYS = ['ad_storage', 'ad_user_data', 'ad_personalization'] as const;

type ConsentCall = [string, string, Record<string, string>];
const consentCalls = (): ConsentCall[] =>
  ((window.dataLayer ?? []) as unknown as IArguments[])
    .map((a) => Array.from(a) as unknown as ConsentCall)
    .filter((c) => c[0] === 'consent');

describe('Consent Mode ad signals', () => {
  beforeEach(() => {
    delete window.gtag;
    delete window.dataLayer;
    localStorage.clear();
    document.head.querySelectorAll('script').forEach((n) => n.remove());
    document.cookie.split(';').forEach((c) => {
      document.cookie = `${c.split('=')[0].trim()}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
    });
    resetAnalyticsState();
    initAnalytics({ platform: 'student', gaMeasurementId: 'G-TEST123' });
  });

  it('"Accept all" grants analytics but keeps every ad signal denied', () => {
    const before = consentCalls().length;
    const record = acceptAllConsent();
    expect(record.categories.marketing).toBe(true); // the stored choice is unchanged
    const updates = consentCalls().slice(before).filter((c) => c[1] === 'update');
    expect(updates.length).toBeGreaterThan(0);
    expect(updates.some((c) => c[2].analytics_storage === 'granted')).toBe(true);
    for (const [, , params] of updates) {
      for (const k of AD_KEYS) expect(params[k]).toBe('denied');
    }
  });

  it('never sends "granted" for an ad signal, whatever is chosen', () => {
    acceptAllConsent();
    saveConsent('customized', { analytics: true, marketing: true });
    saveConsent('customized', { analytics: false, marketing: true });
    rejectAllConsent();
    updateGa4Consent(true);
    const calls = consentCalls();
    expect(calls[0][1]).toBe('default');
    for (const [, , params] of calls) {
      for (const k of AD_KEYS) expect(params[k]).toBe('denied');
    }
  });

  it('turning analytics off sends analytics_storage denied', () => {
    acceptAllConsent();
    const before = consentCalls().length;
    rejectAllConsent();
    const updates = consentCalls().slice(before).filter((c) => c[1] === 'update');
    expect(updates.at(-1)?.[2].analytics_storage).toBe('denied');
  });
});
