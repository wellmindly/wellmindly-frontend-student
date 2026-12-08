import { useEffect } from "react";

/* ============================================================================
   Per-route <title> and meta description.

   index.html carries the defaults. A page calls `usePageMeta(...)`; the hook
   sets document.title ("Page — WellMindly") and meta[name=description], and
   puts the index.html defaults (constants above) back when the page unmounts,
   so a route without its own entry never shows the previous page's text.
   ========================================================================= */

export const SITE_NAME = "WellMindly";

/** Must match <title> and meta[name=description] in index.html. */
export const DEFAULT_TITLE = "WellMindly | Student Wellbeing & Counseling";
export const DEFAULT_DESCRIPTION =
  "WellMindly is a warm, anonymous space for university students to check in, discover strengths, and connect with wellbeing counselors.";

export interface PageMeta {
  /** Page name only; the site name is appended by `formatTitle`. */
  title: string;
  description?: string;
}

/** Public pages. Keep titles short and descriptions under ~160 characters. */
export const PAGE_META = {
  home: {
    title: "Get to know yourself, feel a little better",
    description:
      "A private space for university students to check in, discover strengths, and talk to a counselor when you want to.",
  },
  about: {
    title: "About",
    description:
      "Why WellMindly exists: private check-ins, honest self-discovery and real counselors for students in higher education.",
  },
  contact: {
    title: "Contact",
    description: "Questions, feedback or partnership ideas? Send the WellMindly team a message.",
  },
  university: {
    title: "For universities",
    description:
      "Bring WellMindly to your campus: confidential student check-ins, counselor booking and aggregate reporting with no identifying data.",
  },
  counselors: {
    title: "For counselors",
    description:
      "Join WellMindly as a counselor or coach. Set your own schedule and support students through booked sessions.",
  },
  crisis: {
    title: "Crisis support and helplines",
    description:
      "If you or someone near you is in danger or in crisis, find helplines by country and who to call right now.",
  },
  resources: {
    title: "Student resource hub: stress, safety plan, finding help",
    description:
      "A plain guide for students: spot when stress is more than usual, talk to a struggling friend, build a safety plan and find help.",
  },
  privacy: {
    title: "Privacy policy",
    description: "What WellMindly collects, why, who sees it, and how you can delete it.",
  },
  terms: {
    title: "Terms of service",
    description: "The terms for using WellMindly, including what it is and is not.",
  },
  deleteAccount: {
    title: "Delete your account",
    description:
      "Permanently delete your WellMindly account and the data linked to it, using an email code to confirm.",
  },
  dashboard: {
    title: "Dashboard",
  },
  notFound: {
    title: "Page not found",
    description: "That page doesn't exist. Head back to WellMindly, or find helplines if you need support now.",
  },
  verifySubscription: {
    title: "Confirm your email",
    description: "Confirm your email to get updates when WellMindly counselor booking opens.",
  },
  login: {
    title: "Sign in",
    description: "Sign in to WellMindly to check in, see your results and book counselor sessions.",
  },
  register: {
    title: "Create your account",
    description: "Create a free WellMindly account to save your check-ins and book counselor sessions.",
  },
  resetPassword: {
    title: "Reset your password",
    description: "Get an email code to set a new WellMindly password.",
  },
} satisfies Record<string, PageMeta>;

/** "About" -> "About — WellMindly". */
export function formatTitle(title: string): string {
  return `${title} — ${SITE_NAME}`;
}

function descriptionTag(create: boolean): HTMLMetaElement | null {
  let tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!tag && create) {
    tag = document.createElement("meta");
    tag.name = "description";
    document.head.appendChild(tag);
  }
  return tag;
}

/** Set the title and description for the current page; restore defaults on unmount. */
export function usePageMeta({ title, description }: PageMeta): void {
  useEffect(() => {
    document.title = formatTitle(title);
    if (description !== undefined) {
      descriptionTag(true)!.setAttribute("content", description);
    }

    return () => {
      document.title = DEFAULT_TITLE;
      if (description !== undefined) {
        descriptionTag(true)!.setAttribute("content", DEFAULT_DESCRIPTION);
      }
    };
  }, [title, description]);
}
