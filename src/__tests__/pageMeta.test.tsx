import { describe, it, expect, beforeEach } from 'vitest';
import html from '../../index.html?raw';
import { render } from '@testing-library/react';
import { PAGE_META, DEFAULT_TITLE, DEFAULT_DESCRIPTION, formatTitle, usePageMeta, type PageMeta } from '../lib/pageMeta';

function Page({ meta }: { meta: PageMeta }) {
  usePageMeta(meta);
  return null;
}

const desc = () => document.head.querySelector('meta[name="description"]')?.getAttribute('content');

describe('usePageMeta', () => {
  beforeEach(() => {
    document.title = DEFAULT_TITLE;
    document.head.querySelectorAll('meta[name="description"]').forEach((n) => n.remove());
    const m = document.createElement('meta');
    m.name = 'description';
    m.content = DEFAULT_DESCRIPTION;
    document.head.appendChild(m);
  });

  it('formats titles as "Page — WellMindly"', () => {
    expect(formatTitle('About')).toBe('About — WellMindly');
  });

  it('uses the required crisis title', () => {
    expect(formatTitle(PAGE_META.crisis.title)).toBe('Crisis support and helplines — WellMindly');
  });

  it('sets title and description, and restores defaults on unmount', () => {
    const { unmount } = render(<Page meta={PAGE_META.about} />);
    expect(document.title).toBe('About — WellMindly');
    expect(desc()).toBe(PAGE_META.about.description);
    unmount();
    expect(document.title).toBe(DEFAULT_TITLE);
    expect(desc()).toBe(DEFAULT_DESCRIPTION);
  });

  it('updates when the meta changes (e.g. login to sign up)', () => {
    const { rerender } = render(<Page meta={PAGE_META.login} />);
    expect(document.title).toBe('Sign in — WellMindly');
    rerender(<Page meta={PAGE_META.register} />);
    expect(document.title).toBe('Create your account — WellMindly');
    expect(desc()).toBe(PAGE_META.register.description);
  });

  it('creates the description tag when absent and restores the default on unmount', () => {
    document.head.querySelector('meta[name="description"]')?.remove();
    const { unmount } = render(<Page meta={PAGE_META.contact} />);
    expect(desc()).toBe(PAGE_META.contact.description);
    unmount();
    expect(desc()).toBe(DEFAULT_DESCRIPTION);
  });

  it('does not leave the dashboard title behind on a route without meta', () => {
    const { unmount } = render(<Page meta={PAGE_META.dashboard} />);
    expect(document.title).toBe('Dashboard — WellMindly');
    unmount(); // navigate to a route that sets no meta
    expect(document.title).toBe(DEFAULT_TITLE);
    expect(desc()).toBe(DEFAULT_DESCRIPTION);
  });

  it('page switch: B takes over from A and a later no-meta route gets the defaults', () => {
    const a = render(<Page meta={PAGE_META.about} />);
    a.unmount();
    const b = render(<Page meta={PAGE_META.verifySubscription} />);
    expect(document.title).toBe('Confirm your email — WellMindly');
    b.unmount();
    expect(document.title).toBe(DEFAULT_TITLE);
  });

  it('keeps index.html defaults in sync with the constants', () => {
    expect(html).toContain(`<title>${DEFAULT_TITLE}</title>`);
    expect(html).toContain(`content="${DEFAULT_DESCRIPTION}"`);
  });

  it('has a distinct title for every public page, none using banned words', () => {
    const titles = Object.values(PAGE_META).map((m) => m.title);
    expect(new Set(titles).size).toBe(titles.length);
    const banned = /journey|wellness|mental health|resilience|transform|empower/i;
    for (const m of Object.values(PAGE_META)) {
      expect(`${m.title} ${'description' in m ? m.description : ''}`).not.toMatch(banned);
      expect(('description' in m ? m.description : '').length).toBeLessThanOrEqual(160);
    }
  });
});
