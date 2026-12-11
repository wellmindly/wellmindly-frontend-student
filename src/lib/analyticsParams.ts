/**
 * Fixed values for analytics params, kept apart from lib/analytics.ts so that
 * call sites can build params without importing the tracker itself (tests mock
 * the tracker with only `trackEvent`).
 */

/**
 * The only values `quiz_name` can carry, keyed by Discover quiz id (the keys of
 * TESTS in components/discover/types.ts; a unit test keeps the two in step).
 * Plain names from the quiz titles, so GA reports read clearly and carry no
 * clinical label. Any other id is sent as "other", so a quiz id can never
 * smuggle text into GA. Never answers, scores, bands or results.
 */
export const QUIZ_NAMES = {
  phq9: 'wellbeing_check_in',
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
