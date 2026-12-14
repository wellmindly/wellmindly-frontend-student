export interface CoachItem {
  id?: string;
  name: string;
  role: string;
  init: string;
  /** First three labels (older field; see lib/expertise.ts). */
  specs: string[];
  /** C-24: every area, as { key, label }. */
  expertise?: { key: string; label: string }[];
  /** Every area's label (older servers send only this). */
  specializations?: string[];
  bio?: string;
  avatarUrl?: string;
  rating?: number | null;
  totalReviews?: number;
}
