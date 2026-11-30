import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import { PAGE_META, formatTitle, usePageMeta, type PageMeta } from '../lib/pageMeta';

function Page({ meta }: { meta: PageMeta }) {
  usePageMeta(meta);
  return null;
}

const desc = () => document.head.querySelector('meta[name="description"]')?.getAttribute('content');

describe('usePageMeta', () => {
  beforeEach(() => {
    document.title = 'Default';
    document.head.querySelectorAll('meta[name="description"]').forEach((n) => n.remove());
    const m = document.createElement('meta');
    m.name = 'description';
    m.content = 'Default description';
    document.head.appendChild(m);
  });

  it('formats titles as "Page — Wellmindly"', () => {
    expect(formatTitle('About')).toBe('About — Wellmindly');
  });

  it('uses the required crisis title', () => {
    expect(formatTitle(PAGE_META.crisis.title)).toBe('Crisis support and helplines — Wellmindly');
  });

  it('sets title and description, and restores defaults on unmount', () => {
    const { unmount } = render(<Page meta={PAGE_META.about} />);
    expect(document.title).toBe('About — Wellmindly');
    expect(desc()).toBe(PAGE_META.about.description);
    unmount();
    expect(document.title).toBe('Default');
    expect(desc()).toBe('Default description');
  });

  it('updates when the meta changes (e.g. login to sign up)', () => {
    const { rerender } = render(<Page meta={PAGE_META.login} />);
    expect(document.title).toBe('Sign in — Wellmindly');
    rerender(<Page meta={PAGE_META.register} />);
    expect(document.title).toBe('Create your account — Wellmindly');
    expect(desc()).toBe(PAGE_META.register.description);
  });

  it('creates the description tag when absent and removes it on unmount', () => {
    document.head.querySelector('meta[name="description"]')?.remove();
    const { unmount } = render(<Page meta={PAGE_META.contact} />);
    expect(desc()).toBe(PAGE_META.contact.description);
    unmount();
    expect(desc()).toBeUndefined();
  });

  it('has a distinct title for every public page, none using banned words', () => {
    const titles = Object.values(PAGE_META).map((m) => m.title);
    expect(new Set(titles).size).toBe(titles.length);
    const banned = /journey|wellness|mental health|resilience|transform|empower/i;
    for (const m of Object.values(PAGE_META)) {
      expect(`${m.title} ${m.description}`).not.toMatch(banned);
      expect(m.description.length).toBeLessThanOrEqual(160);
    }
  });
});
