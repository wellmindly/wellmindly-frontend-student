/**
 * Fixed values for analytics params, kept apart from lib/analytics.ts so that
 * call sites can build params without importing the tracker itself (tests mock
 * the tracker with only `trackEvent`).
 */

/**
 * The only values `quiz_name` can carry, keyed by Discover quiz id (the keys of
 * TESTS in components/discover/types.ts; a unit test keeps the two in step).
 * Plain names from the quiz titles, so GA reports read clearly. Any other id is
 * sent as "other", so a quiz id can never smuggle text into GA. Never answers,
 * scores, bands or results.
 *
 * The PHQ-9-based screener (`phq9`) is "other" on purpose: the consent banner
 * promises "Zero clinical assessment data collected", so a screener completion
 * must not be told apart from any other quiz (see quizEventParams).
 */
export const QUIZ_NAMES = {
  phq9: 'other',
  checkin: 'emotional_check_in',
  mood: 'mood_snapshot',
  strengths: 'signature_strengths',
  bigfive: 'personality_profile',
  values: 'what_matters_most',
  strengthshadow: 'strength_and_shadow',
} as const;
export type QuizName = (typeof QUIZ_NAMES)[keyof typeof QUIZ_NAMES] | 'other';

const QUIZ_NAME_VALUES = new Set<string>(Object.values(QUIZ_NAMES));

/** The `quiz_name` for a Discover quiz id. */
export function quizNameFor(id: string | null | undefined): QuizName {
  return id && Object.prototype.hasOwnProperty.call(QUIZ_NAMES, id)
    ? QUIZ_NAMES[id as keyof typeof QUIZ_NAMES]
    : 'other';
}

/** Sanitiser check: a value already in the fixed set passes, anything else becomes "other". */
export function toQuizName(value: unknown): QuizName {
  return typeof value === 'string' && QUIZ_NAME_VALUES.has(value) ? (value as QuizName) : 'other';
}

/** Quizzes that are clinical screeners: GA gets neither their name nor their category. */
const SCREENER_IDS = new Set(['phq9']);

/**
 * The params for `quiz_completed`. For a screener both are "other", because
 * its category ("Self-check") is unique and would identify it as well.
 */
export function quizEventParams(
  id: string | null | undefined,
  category: string,
): { quiz_category: string; quiz_name: QuizName } {
  if (id && SCREENER_IDS.has(id)) return { quiz_category: 'other', quiz_name: 'other' };
  return { quiz_category: category, quiz_name: quizNameFor(id) };
}

/**
 * Discover quiz titles (TESTS[*].title; a unit test keeps them in step). A page
 * title that names one is not sent to analytics as it is (cleanPageTitle).
 */
export const QUIZ_TITLES = [
  'Wellbeing check-in',
  'Emotional check-in',
  'Mood snapshot',
  'Signature strengths',
  'Personality profile',
  'What matters most',
  'Strength & shadow',
] as const;
