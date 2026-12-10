import { rankProfile, TIER_WORD, type Tier } from "./rank";

// ─── Helpers ─────────────────────────────────────────────────────
/**
 * The word for one dimension of a profile (strengths, traits, values): where it
 * sits among the student's OTHER dimensions, not an absolute grade. See rank.ts.
 */
export function dimWords(scores: Record<string, number>): Record<string, string> {
  return Object.fromEntries(rankProfile(scores).map((r) => [r.name, TIER_WORD[r.tier as Tier]]));
}

// ─── Types ───────────────────────────────────────────────────────
export interface TestItem { q: string; d: string }
export interface PairOption { label: string; v: string }
export interface PictureOption { label: string; ic: string; tone: number; c1: string; c2: string }
export interface TypeInfo {
  desc: string; tag: string; tip?: string;
  a?: { label: string; text: string };
  b?: { label: string; text: string };
}
/** The ramp name for kit components with a closed `tone` union (ProgressBar, Card). */
export type TestTone = "primary" | "teal" | "coral" | "gold" | "sage" | "rose";

export interface TestDef {
  title: string;
  /** Gradient start / solid fill. A `var(--color-*)` string, never a hex. */
  accent: string;
  /** Gradient end. Two steps darker on the same ramp. */
  accentTo: string;
  /** Text and icon colour on a light surface. Verified ≥4.5:1 on `--color-surface`. */
  accentInk: string;
  /** Tinted background fill. The ramp's 50 step. */
  accentSoft: string;
  tone: TestTone;
  icon: string; blurb: string; kind: string; tag?: string;
  intro?: string; items?: TestItem[]; topN?: number; card?: boolean; cardLabel?: string;
  reveal?: string; overall?: boolean; archetype?: boolean;
  types?: Record<string, TypeInfo>;
  pairs?: PairOption[][];
  options?: PictureOption[];
  scale?: [string, number][];
}
export interface SavedResult { t: number; summary: string; scores?: Record<string, number>; top?: string[]; levels?: string[][]; tone?: number; label?: string; aiFeedback?: { headline: string; narrative: string; tip: string; insights?: string[] };
  /** Failed attempts to sync this guest result to the server, and the earliest time to try again (lib/guestSync). */
  syncTries?: number; retryAt?: number }

// ─── Test Data ──────────────────────────────────────────────────
export const TESTS: Record<string, TestDef> = {
  // The key stays `phq9` on purpose even though nothing user-facing says PHQ-9
  // any more: it is a saved-result localStorage key and a `?tab=phq9` deep link
  // that `normalizeTab` handles (useDashboard.ts:35), so renaming it would
  // orphan every student's stored result and break existing links. The five
  // items below are PHQ-9 items 1-5 and nothing here is the PHQ-9 - see
  // lib/wellbeing.ts for why the title and bands are what they are.
  phq9: {
    title: "Wellbeing check-in",
    // White text on the result card: teal-500 was 3.6:1, teal-600 clears 4.5:1.
    accent: "var(--color-teal-600)",
    accentTo: "var(--color-teal-700)",
    accentInk: "var(--color-teal-700)",
    accentSoft: "var(--color-teal-50)",
    tone: "teal",
    icon: "clipboard",
    blurb: "Five questions on how the last two weeks have felt. A reflection tool, not a diagnosis.",
    kind: "profile",
    overall: true,
    tag: "Self-check · 2 min",
    intro: "Over the last two weeks, how often have you been bothered by any of the following problems?",
    items: [
      { q: "Little interest or pleasure in doing things?", d: "Interest" }, 
      { q: "Feeling down, depressed, or hopeless?", d: "Mood" }, 
      { q: "Trouble falling or staying asleep, or sleeping too much?", d: "Sleep" }, 
      { q: "Feeling tired or having little energy?", d: "Energy" }, 
      { q: "Poor appetite or overeating?", d: "Appetite" }
    ],
    scale: [
      ["Not at all", 0],
      ["Several days", 1],
      ["More than half the days", 2],
      ["Nearly every day", 3]
    ]
  },
  checkin: { 
    title: "Emotional check-in", 
    accent: "var(--color-plum-500)",
    accentTo: "var(--color-plum-700)",
    accentInk: "var(--color-plum-700)",
    accentSoft: "var(--color-plum-50)",
    tone: "primary",
    icon: "heart", 
    blurb: "A two-minute snapshot. See how you’re really doing, and watch it shift over the weeks.", 
    kind: "profile", 
    overall: true, 
    tag: "Wellbeing · 2 min", 
    intro: "Over the last two weeks…", 
    items: [
      { q: "I have felt cheerful and in good spirits.", d: "Good spirits" }, 
      { q: "I have felt calm and relaxed.", d: "Calm" }, 
      { q: "I have felt active and energetic.", d: "Energy" }, 
      { q: "I woke up feeling fresh and rested.", d: "Rested" }, 
      { q: "My daily life has been filled with things that interest me.", d: "Engaged" }, 
      { q: "I have felt connected to people around me.", d: "Connection" }
    ] 
  },
  mood: { 
    title: "Mood snapshot", 
    // White text on the result card: rose-500 was 4.1:1.
    accent: "var(--color-rose-600)",
    accentTo: "var(--color-rose-700)",
    accentInk: "var(--color-rose-700)",
    accentSoft: "var(--color-rose-50)",
    tone: "rose",
    icon: "cloudSun", 
    blurb: "A one-tap picture check. Fast, honest, and saved in My results.", 
    kind: "picture", 
    tag: "Quick · 15 sec", 
    options: [
      { label: "Bright", ic: "spark", tone: 88, c1: "var(--color-gold-400)", c2: "var(--color-sage-400)" }, 
      { label: "Steady", ic: "compass", tone: 64, c1: "var(--color-sage-400)", c2: "var(--color-sage-600)" }, 
      { label: "Tangled", ic: "bloom", tone: 40, c1: "var(--color-gold-600)", c2: "var(--color-coral-600)" }, 
      { label: "Heavy", ic: "cloud", tone: 20, c1: "var(--color-ink-400)", c2: "var(--color-ink-600)" }, 
      { label: "Tender", ic: "heart", tone: 48, c1: "var(--color-rose-500)", c2: "var(--color-plum-500)" }, 
      { label: "Wired", ic: "zap", tone: 55, c1: "var(--color-gold-500)", c2: "var(--color-rose-500)" }
    ] 
  },
  strengths: { 
    title: "Signature strengths", 
    // White text sits on this gradient (the share card, on the page and as a
    // picture). gold-600 gave 2.73:1; gold-800 to gold-900 is 6.2:1 or better.
    accent: "var(--color-gold-800)",
    accentTo: "var(--color-gold-900)",
    accentInk: "var(--color-gold-800)",
    accentSoft: "var(--color-gold-50)",
    tone: "gold",
    icon: "star", 
    blurb: "Your top five character strengths: the qualities you lead with, on a card made to share.", 
    kind: "rank", 
    topN: 5, 
    tag: "Strengths · 2 min", 
    intro: "How much is this like you?", 
    items: [
      { q: "I love exploring new ideas just to see where they lead.", d: "Curiosity" }, 
      { q: "I often come up with original or inventive ways to do things.", d: "Creativity" }, 
      { q: "I keep going even when something gets hard or boring.", d: "Perseverance" }, 
      { q: "I go out of my way to help people, even in small ways.", d: "Kindness" }, 
      { q: "People tend to look to me to organise or take the lead.", d: "Leadership" }, 
      { q: "I treat everyone fairly, even people I don’t know well.", d: "Fairness" }, 
      { q: "I like making people laugh and lightening the mood.", d: "Humour" }, 
      { q: "I’ll speak up or act even when it feels a bit scary.", d: "Bravery" }, 
      { q: "I genuinely enjoy learning new things for their own sake.", d: "Love of learning" }, 
      { q: "I notice and appreciate the good things in my life.", d: "Gratitude" }, 
      { q: "I work well with others and like being part of a team.", d: "Teamwork" }, 
      { q: "I stay hopeful that things will work out in the end.", d: "Hope" }
    ] 
  },
  bigfive: { 
    title: "Personality profile", 
    // Share card text is white on this gradient, so start at sage-600 (6.5:1).
    accent: "var(--color-sage-600)",
    accentTo: "var(--color-sage-800)",
    accentInk: "var(--color-sage-700)",
    accentSoft: "var(--color-sage-50)",
    tone: "sage",
    icon: "compass", 
    blurb: "Five core traits that add up to an archetype that’s unmistakably you.", 
    kind: "profile", 
    archetype: true, 
    tag: "Identity · 2 min", 
    intro: "How well does this describe you?", 
    items: [
      { q: "I love trying new experiences and ideas.", d: "Openness" }, 
      { q: "I have a vivid imagination and enjoy abstract thinking.", d: "Openness" }, 
      { q: "I get things done and like to be organised.", d: "Conscientiousness" }, 
      { q: "I follow through on what I plan to do.", d: "Conscientiousness" }, 
      { q: "I feel energised around other people.", d: "Extraversion" }, 
      { q: "I start conversations and enjoy being social.", d: "Extraversion" }, 
      { q: "I’m considerate and care about others’ feelings.", d: "Warmth" }, 
      { q: "I trust people and assume the best in them.", d: "Warmth" }, 
      { q: "I stay calm and steady under pressure.", d: "Steadiness" }, 
      { q: "I rarely let small setbacks rattle me.", d: "Steadiness" }
    ] 
  },
  values: { 
    title: "What matters most", 
    // Share card text is white on this gradient: coral-500 was 3.7:1.
    accent: "var(--color-coral-700)",
    accentTo: "var(--color-coral-800)",
    accentInk: "var(--color-coral-700)",
    accentSoft: "var(--color-coral-50)",
    tone: "coral",
    icon: "scale", 
    blurb: "A quick this-or-that that reveals the values you quietly lead with.", 
    kind: "pairs", 
    tag: "Values · 90 sec", 
    // Nine pairs, so each of the six values appears exactly three times and
    // each meets three different others (no pair repeats). With eight pairs
    // Security and Freedom appeared twice and the rest three times, and two
    // pairs were the same pairing reworded, which capped Security and Freedom
    // below the others before the student answered anything.
    pairs: [
      [{ label: "A surprising adventure", v: "Adventure" }, { label: "A safe, settled plan", v: "Security" }], 
      [{ label: "Deep time with one friend", v: "Connection" }, { label: "Winning at something hard", v: "Achievement" }], 
      [{ label: "Total freedom to choose", v: "Freedom" }, { label: "Learning and growing", v: "Growth" }], 
      [{ label: "Trying something risky", v: "Adventure" }, { label: "Helping someone you love", v: "Connection" }], 
      [{ label: "Being recognised for your work", v: "Achievement" }, { label: "A calm, secure week", v: "Security" }], 
      [{ label: "A loyal close circle", v: "Connection" }, { label: "Becoming wiser", v: "Growth" }], 
      [{ label: "Doing it your own way", v: "Freedom" }, { label: "A steady routine you can rely on", v: "Security" }], 
      [{ label: "Mastering a new skill", v: "Growth" }, { label: "Achieving a big goal", v: "Achievement" }], 
      [{ label: "Nobody telling you what to do", v: "Freedom" }, { label: "An open road, no plan", v: "Adventure" }]
    ] 
  },
  strengthshadow: { 
    title: "Strength & shadow", 
    accent: "var(--color-plum-500)",
    accentTo: "var(--color-plum-700)",
    accentInk: "var(--color-plum-700)",
    accentSoft: "var(--color-plum-50)",
    tone: "primary",
    icon: "shield", 
    blurb: "Your greatest strength and its flip side: usually the same trait, turned up.", 
    kind: "type", 
    card: true, 
    cardLabel: "My core strength", 
    reveal: "You’re", 
    tag: "Insight · 2 min", 
    intro: "How much is this like you?", 
    items: [
      { q: "I deeply feel what the people around me are feeling.", d: "The Empath" }, 
      { q: "I notice straight away when someone’s a bit off.", d: "The Empath" }, 
      { q: "I push hard to reach the goals I set.", d: "The Achiever" }, 
      { q: "I’m driven to accomplish and make progress.", d: "The Achiever" }, 
      { q: "I like doing things my own way, on my own terms.", d: "The Free Spirit" }, 
      { q: "I resist being boxed in by rules or routine.", d: "The Free Spirit" }, 
      { q: "I work hard to keep everyone around me happy.", d: "The Peacemaker" }, 
      { q: "I’ll smooth things over to avoid conflict.", d: "The Peacemaker" }
    ], 
    types: { 
      "The Empath": { 
        desc: "You feel the room and make people feel understood. That same depth is also your edge.", 
        tag: "Feels everything", 
        a: { label: "Your strength", text: "Deep empathy: people feel genuinely seen and safe with you." }, 
        b: { label: "Your shadow", text: "You absorb other people’s stress and can lose track of your own needs." }, 
        tip: "You can care deeply without carrying it all. Protect your own energy on purpose." 
      }, 
      "The Achiever": { 
        desc: "You make things happen. The drive that powers you can also run you into the ground.", 
        tag: "Driven to do", 
        a: { label: "Your strength", text: "Real drive and follow-through: you turn intentions into results." }, 
        b: { label: "Your shadow", text: "You can tie your worth to output, and rest can start to feel like failure." }, 
        tip: "You’re enough on the days you achieve nothing. Schedule rest like it’s a deadline." 
      }, 
      "The Free Spirit": { 
        desc: "You’re authentic and independent. The independence that frees you can also isolate you.", 
        tag: "Does it their way", 
        a: { label: "Your strength", text: "Independence and authenticity: you think for yourself and live on your terms." }, 
        b: { label: "Your shadow", text: "You can resist structure and help that would actually make life easier." }, 
        tip: "Some structure is freedom, not a cage. Let a few people in." 
      }, 
      "The Peacemaker": { 
        desc: "You create calm and harmony. The same instinct can quietly cost you your own voice.", 
        tag: "Keeps the peace", 
        a: { label: "Your strength", text: "You bring harmony and steadiness: people feel calmer around you." }, 
        b: { label: "Your shadow", text: "You can bury your own needs and opinions to keep things smooth." }, 
        tip: "Your needs count too. Sometimes honest is kinder than comfortable." 
      } 
    } 
  },
};

/**
 * One archetype for every pair of the five traits (10 pairs), so no student
 * lands on a generic fallback. Matching is by the two highest traits.
 */
const ARCHETYPE = [
  { when: ["Openness", "Extraversion"], name: "The Explorer", desc: "Curious and outgoing, chasing new experiences and bringing people along." },
  { when: ["Conscientiousness", "Steadiness"], name: "The Anchor", desc: "Reliable and calm, the steady one others lean on." },
  { when: ["Warmth", "Extraversion"], name: "The Connector", desc: "Warm and social, building bridges and bringing energy to a room." },
  { when: ["Openness", "Conscientiousness"], name: "The Architect", desc: "Imaginative and disciplined, turning big ideas into real things." },
  { when: ["Warmth", "Steadiness"], name: "The Harmoniser", desc: "Caring and even-keeled, keeping things calm and kind." },
  { when: ["Openness", "Steadiness"], name: "The Seeker", desc: "Curious and unhurried: ideas are your playground, and you explore them from a calm place." },
  { when: ["Openness", "Warmth"], name: "The Storyteller", desc: "Imaginative and warm, drawn to people's stories and the ideas behind them." },
  { when: ["Conscientiousness", "Extraversion"], name: "The Driver", desc: "Organised and outgoing, getting things moving and bringing people with you." },
  { when: ["Conscientiousness", "Warmth"], name: "The Caretaker", desc: "Dependable and kind, the one who remembers and follows through for others." },
  { when: ["Extraversion", "Steadiness"], name: "The Spark", desc: "Outgoing and hard to rattle, bringing energy that stays steady under pressure." },
];

export const VALUE_DESC: Record<string, string> = {
  Adventure: "You’re drawn to the new, growing by leaping.",
  Security: "You value stability and a sure footing.",
  Connection: "People come first; relationships are your anchor.",
  Achievement: "You’re driven to accomplish and rise to challenges.",
  Freedom: "Autonomy matters: you do it your way.",
  Growth: "You’re here to learn and become more.",
};

/** Discovery hub order, excludes 'checkin' which lives on its own dedicated tab */
export const DISCOVER_TEST_ORDER = ["mood", "strengths", "bigfive", "values", "strengthshadow"];
export const STORAGE_KEY = "wm-discover";
const COUNT_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
/** "Five short tests", from the list the hub really shows. */
export const HUB_TAGLINE = `${COUNT_WORDS[DISCOVER_TEST_ORDER.length] ?? DISCOVER_TEST_ORDER.length} short tests, private to you. Never a diagnosis.`;

/** "2 min" from a tag like "Strengths · 2 min". */
export function testDuration(tag?: string): string {
  const part = tag?.split("·").pop()?.trim();
  return part && /\d/.test(part) ? part : "~2 min";
}

/**
 * Tests the student has finished, from the server's history, matched on the
 * stored title (the same way the Quizzes hub and useDashboard match them).
 */
export function completedTestIds(timeline: ReadonlyArray<{ quizTitle?: string }> | null | undefined): Set<string> {
  const titles = new Set((timeline ?? []).map((r) => r.quizTitle));
  return new Set(Object.keys(TESTS).filter((id) => titles.has(TESTS[id].title)));
}

// ─── Storage ─────────────────────────────────────────────────────
export function loadAll(): Record<string, SavedResult[]> {
  try { const v = localStorage.getItem(STORAGE_KEY); return v ? JSON.parse(v) : {}; } catch { return {}; }
}
export function saveAll(o: Record<string, SavedResult[]>) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(o)); } catch { /* noop */ }
}
export function saveResult(id: string, res: SavedResult) {
  const a = loadAll(); if (!a[id]) a[id] = []; a[id].push(res); saveAll(a);
}

// ─── Scoring ─────────────────────────────────────────────────────
export function scoreProfile(items: TestItem[], resp: number[], scale?: [string, number][]): Record<string, number> {
  const s: Record<string, number> = {}, c: Record<string, number> = {};
  let minPoints = 1;
  let maxPoints = 5;
  if (scale && scale.length > 0) {
    const vals = scale.map(x => x[1]);
    minPoints = Math.min(...vals);
    maxPoints = Math.max(...vals);
  }
  const range = maxPoints - minPoints || 1;

  items.forEach((it, i) => { 
    const fallback = scale ? minPoints : 3;
    const v = resp[i] !== undefined ? resp[i] : fallback; 
    s[it.d] = (s[it.d] || 0) + v; 
    c[it.d] = (c[it.d] || 0) + 1; 
  });
  const o: Record<string, number> = {};
  Object.keys(s).forEach(d => { 
    o[d] = Math.round(((s[d] / c[d]) - minPoints) / range * 100); 
  });
  return o;
}
/** Score first; equal scores keep question order. See rank.ts for the tie rule. */
export function rankDims(sc: Record<string, number>): [string, number][] {
  return rankProfile(sc).map((r) => [r.name, r.score]);
}
export function pickArchetype(sc: Record<string, number>) {
  const r = rankProfile(sc);
  // Every trait the same: nothing leads, so do not invent a leader.
  if (r.length > 1 && r.every((x) => x.tier === "level")) {
    return { name: "The All-rounder", desc: "Your five traits sit level, so none of them leads. You can flex to whatever the day needs." };
  }
  const top = [r[0]?.name, r[1]?.name];
  for (const a of ARCHETYPE) { if (a.when.every(w => top.includes(w))) return a; }
  // Only reachable with trait names this table does not know (older saved rows).
  return { name: "Your own mix", desc: "You lead with " + top.filter(Boolean).map(t => t.toLowerCase()).join(" and ") + "." };
}
