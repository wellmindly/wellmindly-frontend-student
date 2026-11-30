import { useEffect } from "react";

/* ============================================================================
   Per-route <title> and meta description.

   index.html carries the defaults. A page calls `usePageMeta(...)`; the hook
   sets document.title ("Page — Wellmindly") and meta[name=description], and
   puts the index.html defaults back when the page unmounts so a route without
   its own entry never shows the previous page's text.
   ========================================================================= */

export const SITE_NAME = "Wellmindly";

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
      "Why Wellmindly exists: private check-ins, honest self-discovery and real counselors for students in higher education.",
  },
  contact: {
    title: "Contact",
    description: "Questions, feedback or partnership ideas? Send the Wellmindly team a message.",
  },
  university: {
    title: "For universities",
    description:
      "Bring Wellmindly to your campus: confidential student check-ins, counselor booking and aggregate reporting with no identifying data.",
  },
  counselors: {
    title: "For counselors",
    description:
      "Join Wellmindly as a counselor or coach. Set your own schedule and support students through booked sessions.",
  },
  crisis: {
    title: "Crisis support and helplines",
    description:
      "If you or someone near you is in danger or in crisis, find helplines by country and who to call right now.",
  },
  discover: {
    title: "Discover",
    description:
      "Short self-discovery quizzes on strengths, personality and how you are doing. Free, private, and no account needed.",
  },
  privacy: {
    title: "Privacy policy",
    description: "What Wellmindly collects, why, who sees it, and how you can delete it.",
  },
  terms: {
    title: "Terms of service",
    description: "The terms for using Wellmindly, including what it is and is not.",
  },
  deleteAccount: {
    title: "Delete your account",
    description:
      "Permanently delete your Wellmindly account and the data linked to it, using an email code to confirm.",
  },
  login: {
    title: "Sign in",
    description: "Sign in to Wellmindly to check in, see your results and book counselor sessions.",
  },
  register: {
    title: "Create your account",
    description: "Create a free Wellmindly account to save your check-ins and book counselor sessions.",
  },
  resetPassword: {
    title: "Reset your password",
    description: "Get an email code to set a new Wellmindly password.",
  },
} satisfies Record<string, PageMeta>;

/** "About" -> "About — Wellmindly". */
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
    const prevTitle = document.title;
    const existing = descriptionTag(false);
    const prevDescription = existing ? existing.getAttribute("content") : null;

    document.title = formatTitle(title);
    if (description !== undefined) {
      descriptionTag(true)!.setAttribute("content", description);
    }

    return () => {
      document.title = prevTitle;
      if (description !== undefined) {
        const tag = descriptionTag(false);
        if (tag) {
          if (prevDescription === null) tag.remove();
          else tag.setAttribute("content", prevDescription);
        }
      }
    };
  }, [title, description]);
}
