import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  initAnalytics,
  trackPageView,
  trackEvent,
  setStudentContext,
  resetAnalyticsState,
  saveConsent,
  withdrawConsent,
  hasAnalyticsConsent,
  sanitizeEventParams,
  sanitizePagePath,
  cleanReferrer,
  cleanPageTitle,
} from '../lib/analytics';

describe('WellMindly Analytics & Consent System', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    delete window.gtag;
    delete window.clarity;
    delete window.dataLayer;
    localStorage.clear();
    resetAnalyticsState();

    document.cookie.split(';').forEach((cookie) => {
      const eqPos = cookie.indexOf('=');
      const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
      document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
    });
  });

  describe('Basic Consent Mode & Privacy Gates', () => {
    it('defaults to DENIED consent and does NOT send pageviews or events before consent', () => {
      const gtagMock = vi.fn();
      const clarityMock = vi.fn();
      window.gtag = gtagMock;
      window.clarity = clarityMock;

      initAnalytics({
        platform: 'student',
        gaMeasurementId: 'G-TEST123',
        clarityProjectId: 'cl-test-123',
      });

      expect(hasAnalyticsConsent()).toBe(false);

      trackPageView('/dashboard');
      trackEvent('primary_cta_clicked', { cta_id: 'hero_btn' });

      const pageViewCalls = gtagMock.mock.calls.filter((call) => call[1] === 'page_view');
      const customEventCalls = gtagMock.mock.calls.filter((call) => call[1] === 'primary_cta_clicked');
      expect(pageViewCalls).toHaveLength(0);
      expect(customEventCalls).toHaveLength(0);
      expect(clarityMock).not.toHaveBeenCalledWith('event', 'primary_cta_clicked');
    });

    it('enables tracking after explicit consent is granted', () => {
      const gtagMock = vi.fn();
      const clarityMock = vi.fn();
      window.gtag = gtagMock;
      window.clarity = clarityMock;

      initAnalytics({
        platform: 'student',
        gaMeasurementId: 'G-TEST123',
        clarityProjectId: 'cl-test-123',
      });

      saveConsent('accepted_all', { analytics: true });
      expect(hasAnalyticsConsent()).toBe(true);

      trackPageView('/dashboard', 'Student Dashboard');
      trackEvent('primary_cta_clicked', { cta_id: 'explore_feature' });

      expect(gtagMock).toHaveBeenCalledWith(
        'event',
        'page_view',
        expect.objectContaining({
          page_path: '/dashboard',
          page_title: 'Student Dashboard',
          platform: 'student',
        })
      );
      expect(gtagMock).toHaveBeenCalledWith(
        'event',
        'primary_cta_clicked',
        expect.objectContaining({
          cta_id: 'explore_feature',
          platform: 'student',
        })
      );
    });

    it('immediately stops tracking and clears cookies upon consent withdrawal', () => {
      const gtagMock = vi.fn();
      window.gtag = gtagMock;

      saveConsent('accepted_all', { analytics: true });
      initAnalytics({
        platform: 'student',
        gaMeasurementId: 'G-TEST123',
      });

      expect(hasAnalyticsConsent()).toBe(true);

      withdrawConsent();
      expect(hasAnalyticsConsent()).toBe(false);

      gtagMock.mockClear();
      trackPageView('/dashboard');
      trackEvent('primary_cta_clicked', { cta_id: 'btn' });

      expect(gtagMock).not.toHaveBeenCalledWith('event', 'page_view', expect.anything());
      expect(gtagMock).not.toHaveBeenCalledWith('event', 'primary_cta_clicked', expect.anything());
    });
  });

  describe('Microsoft Clarity Under-18 Restriction Gate', () => {
    it('keeps Clarity disabled by default due to user age eligibility restrictions', () => {
      const clarityMock = vi.fn();
      window.clarity = clarityMock;
      saveConsent('accepted_all', { analytics: true });

      initAnalytics({
        platform: 'student',
        gaMeasurementId: 'G-TEST123',
        clarityProjectId: 'cl-test-123',
        // enableClarity is omitted; defaults to false
      });

      setStudentContext({
        isUniversityStudent: true,
        role: 'STUDENT',
        anonymousId: 'std_98765432',
      });

      // Clarity identify should NOT be called because Clarity is disabled by default
      expect(clarityMock).not.toHaveBeenCalledWith('identify', 'std_98765432');
    });

    it('allows Clarity only when explicitly enabled following legal/age verification', () => {
      const clarityMock = vi.fn();
      window.clarity = clarityMock;
      saveConsent('accepted_all', { analytics: true });

      initAnalytics({
        platform: 'student',
        gaMeasurementId: 'G-TEST123',
        clarityProjectId: 'cl-test-123',
        enableClarity: true, // Explicitly verified
      });

      setStudentContext({
        isUniversityStudent: true,
        role: 'STUDENT',
        anonymousId: 'std_98765432',
      });

      expect(clarityMock).toHaveBeenCalledWith('identify', 'std_98765432');
    });
  });

  describe('Safe Payload Sanitization & PII Protection', () => {
    it('drops sensitive fields such as passwords, tokens, journals, and reflections', () => {
      const sanitized = sanitizeEventParams(
        {
          rating: 4,
          student_password: 'supersecretpassword',
          jwt_token: 'bearer.token.payload',
          journal_note: 'private emotional thoughts',
          assessment_answer: 'option A',
          email: 'student@campus.ac.in',
        },
        'student',
        'production'
      );

      expect(sanitized.rating).toBeUndefined();
      expect(sanitized.email).toBe('...@campus.ac.in');
      expect(sanitized.platform).toBe('student');
      expect(sanitized.environment).toBe('production');

      expect(sanitized.student_password).toBeUndefined();
      expect(sanitized.jwt_token).toBeUndefined();
      expect(sanitized.journal_note).toBeUndefined();
      expect(sanitized.assessment_answer).toBeUndefined();
    });

    it('strips authentication callback tokens and sensitive URL parameters', () => {
      const dirtyUrl =
        '/login?token=jwt.secret.value&code=oauth_auth_code_12345&email=student@uni.edu&tab=overview&page=2';
      const cleanUrl = sanitizePagePath(dirtyUrl);

      expect(cleanUrl).toBe('/login?tab=overview&page=2');
      expect(cleanUrl).not.toContain('jwt.secret.value');
      expect(cleanUrl).not.toContain('oauth_auth_code_12345');
      expect(cleanUrl).not.toContain('student@uni.edu');
    });

    describe('page paths never say which quiz or result was opened', () => {
      it.each([
        ['/dashboard?tab=phq9&showResult=phq9', '/dashboard?tab=discover'],
        ['/dashboard?tab=checkin&showResult=checkin', '/dashboard?tab=discover'],
        ['/dashboard?tab=discover&showResult=strengths', '/dashboard?tab=discover'],
        ['/dashboard?tab=PHQ9', '/dashboard?tab=discover'],
        ['/discover?start=checkin', '/discover'],
        ['/discover?testId=phq9', '/discover'],
        ['/discover?ShowResult=phq9&TESTID=values&Start=mood', '/discover'],
        ['/login?testId=phq9', '/login'],
      ])('strips result params and quiz-id tabs: %s', (dirty, clean) => {
        expect(sanitizePagePath(dirty)).toBe(clean);
      });

      it('cleans the path nested in ?redirect=, and drops a redirect that is not a path', () => {
        const nested = encodeURIComponent('/dashboard?tab=phq9&showResult=phq9');
        expect(sanitizePagePath(`/login?redirect=${nested}`)).toBe(
          `/login?redirect=${encodeURIComponent('/dashboard?tab=discover')}`,
        );
        expect(sanitizePagePath('/login?redirect=https%3A%2F%2Fevil.example%2Fphq9')).toBe('/login');
        expect(sanitizePagePath(`/login?redirect=${nested}`)).not.toMatch(/phq9|showResult/i);
      });

      it.each([
        ['/discover/phq9', '/discover/:test'],
        ['/discover/anything-else', '/discover/:test'],
        ['/results/5f3c2a', '/results/:id'],
        ['/results/123/share', '/results/:id/share'],
        ['/report/abc', '/report/:id'],
        ['/phq9', '/:test'],
        ['/dashboard/strengthshadow', '/dashboard/:test'],
        ['/sessions/3fa85f64-5717-4562-b3fc-2c963f66afa6', '/sessions/:id'],
        ['/students/42', '/students/:id'],
        ['/u/student%40uni.edu', '/u/:id'],
        ['/x/ckq8f2l7c0000s9yzabcdefgh', '/x/:id'],
      ])('generalises quiz, result and id segments: %s', (dirty, clean) => {
        expect(sanitizePagePath(dirty)).toBe(clean);
      });

      it('drops the fragment', () => {
        expect(sanitizePagePath('/dashboard?tab=overview#showResult=phq9')).toBe('/dashboard?tab=overview');
      });

      it.each([
        '/',
        '/login',
        '/register',
        '/crisis',
        '/about',
        '/resources',
        '/counselors',
        '/privacy',
        '/terms',
        '/delete-account',
        '/verify-subscription',
        '/university',
        '/discover',
        '/dashboard',
        '/dashboard?tab=overview',
        '/dashboard?tab=discover',
        '/dashboard?tab=talkmindly',
        '/dashboard?tab=writemindly',
        '/dashboard?tab=sessionbooking',
        '/dashboard?tab=assessments',
        '/dashboard?tab=profile',
        '/login?tab=overview&page=2',
        '/?utm_source=insta&utm_medium=social',
      ])('leaves an ordinary path unchanged: %s', (path) => {
        expect(sanitizePagePath(path)).toBe(path);
      });

      it('sends the cleaned path in the GA page view', () => {
        saveConsent('accepted_all', { analytics: true });
        const gtagMock = vi.fn();
        window.gtag = gtagMock;
        initAnalytics({ platform: 'student', gaMeasurementId: 'G-TEST123' });

        trackPageView('/dashboard?tab=phq9&showResult=phq9', 'Dashboard');

        const views = gtagMock.mock.calls.filter((c) => c[0] === 'event' && c[1] === 'page_view');
        expect(views).toHaveLength(1);
        expect(views[0][2]).toMatchObject({ page_path: '/dashboard?tab=discover' });
        expect(JSON.stringify(views)).not.toMatch(/phq9|showResult/i);
      });
    });

    describe('no GA hit carries the raw browser URL, referrer or title', () => {
      const RAW = '/dashboard?tab=phq9&showResult=phq9';
      const CLEAN_LOCATION = `${window.location.origin}/dashboard?tab=discover`;
      let restore: () => void;

      beforeEach(() => {
        const before = window.location.pathname + window.location.search;
        window.history.replaceState(null, '', RAW);
        const titleBefore = document.title;
        document.title = 'Wellbeing check-in — WellMindly';
        Object.defineProperty(document, 'referrer', {
          configurable: true,
          get: () => `${window.location.origin}/login?redirect=%2Fdashboard%3Ftab%3Dphq9%26showResult%3Dphq9`,
        });
        restore = () => {
          window.history.replaceState(null, '', before);
          document.title = titleBefore;
          delete (document as unknown as { referrer?: string }).referrer;
        };
      });
      afterEach(() => restore());

      function runSession() {
        saveConsent('accepted_all', { analytics: true });
        const gtagMock = vi.fn();
        window.gtag = gtagMock;
        initAnalytics({ platform: 'student', gaMeasurementId: 'G-TEST123' });
        trackPageView(RAW);
        trackEvent('quiz_completed', { quiz_category: 'other', quiz_name: 'other' });
        trackEvent('login_completed', { method: 'email' });
        trackEvent('check_in_completed');
        return gtagMock;
      }

      it('config, set, page views and every event carry the cleaned page_location', () => {
        const gtagMock = runSession();
        const config = gtagMock.mock.calls.find((c) => c[0] === 'config');
        expect(config?.[2]).toMatchObject({ page_location: CLEAN_LOCATION, page_referrer: '', page_title: 'WellMindly' });

        const sets = gtagMock.mock.calls.filter((c) => c[0] === 'set' && typeof c[1] === 'object');
        expect(sets.some((c) => c[1].page_location === CLEAN_LOCATION)).toBe(true);

        const events = gtagMock.mock.calls.filter((c) => c[0] === 'event');
        expect(events.map((c) => c[1])).toEqual(['page_view', 'quiz_completed', 'login_completed', 'check_in_completed']);
        for (const [, , params] of events) {
          expect(params).toMatchObject({ page_location: CLEAN_LOCATION, page_referrer: '', page_title: 'WellMindly' });
        }
        // The page view's set comes before the page view itself.
        const setIndex = gtagMock.mock.calls.findIndex((c) => c[0] === 'set' && c[1]?.page_location);
        const viewIndex = gtagMock.mock.calls.findIndex((c) => c[0] === 'event' && c[1] === 'page_view');
        expect(setIndex).toBeLessThan(viewIndex);
      });

      it('no gtag argument anywhere contains phq9, showResult or a quiz title', () => {
        const gtagMock = runSession();
        const all = JSON.stringify(gtagMock.mock.calls);
        expect(all).not.toMatch(/phq9|showResult|wellbeing check-in/i);
      });

      it('callers cannot override page_location', () => {
        saveConsent('accepted_all', { analytics: true });
        const gtagMock = vi.fn();
        window.gtag = gtagMock;
        initAnalytics({ platform: 'student', gaMeasurementId: 'G-TEST123' });
        trackEvent('primary_cta_clicked', { page_location: `https://x.test${RAW}` });
        const event = gtagMock.mock.calls.find((c) => c[0] === 'event');
        expect(event?.[2].page_location).toBe(CLEAN_LOCATION);
      });

      it('the native app uses the fixed site origin with the cleaned path', async () => {
        const native = await import('../lib/native');
        vi.spyOn(native, 'isNativeApp').mockReturnValue(true);
        const gtagMock = runSession();
        for (const c of gtagMock.mock.calls.filter((c) => c[0] === 'event')) {
          expect(c[2].page_location).toBe('https://www.wellmindly.com/dashboard?tab=discover');
        }
        expect(JSON.stringify(gtagMock.mock.calls)).not.toMatch(/phq9|showResult/i);
      });
    });

    it('cleans referrers: none or same origin is empty, external keeps origin and path only', () => {
      const own = 'https://www.wellmindly.com';
      expect(cleanReferrer('', own)).toBe('');
      expect(cleanReferrer(`${own}/dashboard?tab=phq9&showResult=phq9`, own)).toBe('');
      expect(cleanReferrer('https://www.google.com/search?q=phq9+test#x', own)).toBe('https://www.google.com/search');
      expect(cleanReferrer('https://l.instagram.com/results/abc123?u=1', own)).toBe('https://l.instagram.com/results/:id');
      expect(cleanReferrer('not a url', own)).toBe('');
    });

    it('a page title naming a quiz is sent as a generic title', () => {
      expect(cleanPageTitle('Wellbeing check-in — WellMindly')).toBe('WellMindly');
      expect(cleanPageTitle('PHQ-9 results')).toBe('WellMindly');
      expect(cleanPageTitle('Dashboard — WellMindly')).toBe('Dashboard — WellMindly');
      expect(cleanPageTitle('x'.repeat(150))).toHaveLength(100);
    });

    it('sets anonymous student context without leaking raw emails or PII', () => {
      saveConsent('accepted_all', { analytics: true });
      const gtagMock = vi.fn();
      window.gtag = gtagMock;

      initAnalytics({
        platform: 'student',
        gaMeasurementId: 'G-TEST123',
      });

      setStudentContext({
        isUniversityStudent: true,
        role: 'STUDENT',
        anonymousId: 'std_98765432',
      });

      expect(gtagMock).toHaveBeenCalledWith('set', 'user_properties', {
        is_uni_student: 'yes',
        user_role: 'STUDENT',
        platform: 'student',
      });
    });
  });

  describe('Missing configuration handling', () => {
    it('handles missing measurement IDs safely without throwing errors', () => {
      expect(() =>
        initAnalytics({
          platform: 'student',
          gaMeasurementId: '',
          clarityProjectId: '',
        })
      ).not.toThrow();

      expect(() => trackPageView('/test')).not.toThrow();
      expect(() => trackEvent('primary_cta_clicked', { cta_id: 'hero_btn' })).not.toThrow();
    });
  });
});
