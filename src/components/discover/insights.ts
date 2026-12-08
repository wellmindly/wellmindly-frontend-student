/* ============================================================================
   Plain-language copy for the Discover results that are profiles: signature
   strengths, personality traits, values and the mood picture.

   Two jobs:
     1. DIM_INFO: what each dimension is, and what it looks like in student
        life. Shown on the result so a bar is never just a word and a length.
     2. fallbackFeedback: the "What stood out" and "Try this next" text when the
        AI paragraph is not there. Keyed to the student's own top and lowest
        dimensions (several variants per instrument), never one line per quiz.

   Voice: warm, plain, non-clinical. Describes how someone leans right now; it
   never labels the person. Lines are 25 words or fewer.
   ========================================================================= */
import { levelAtCut, rankProfile, TIER_PHRASE, type RankedDim } from "./rank";

export interface DimInfo {
  /** One line: what it is. */
  what: string;
  /** One line: what it looks like in student life. */
  student: string;
  /** A small thing to try when this is the top dimension. */
  tip: string;
  /** A gentle line for when it is in the lowest group. */
  ease: string;
}

export const STRENGTH_INFO: Record<string, DimInfo> = {
  Curiosity: {
    what: "Wanting to explore, ask questions and see where an idea leads.",
    student: "Shows up as following a topic past the syllabus, or asking the question nobody else does.",
    tip: "Pick one question you've been curious about and give it twenty minutes this week, with no outcome needed.",
    ease: "If you'd like more of it, try asking one \"why\" about something ordinary today.",
  },
  Creativity: {
    what: "Coming up with original ways to do or make things.",
    student: "Helps with projects and problem sets, and with finding a new angle when the usual one stalls.",
    tip: "Do one task this week a different way than usual, even something small like how you take notes.",
    ease: "If you'd like more of it, doodle or rearrange something for five minutes with no point.",
  },
  Perseverance: {
    what: "Keeping going when something is hard or dull.",
    student: "Gets you through long assignments, revision weeks and the middle of a project that has lost its shine.",
    tip: "Choose one task that's dragging and set a ten-minute timer. Stopping when it rings is allowed.",
    ease: "If you'd like more of it, break one big task into a first step you can finish today.",
  },
  Kindness: {
    what: "Going out of your way to help others, even in small ways.",
    student: "Looks like sharing notes, checking on a flatmate, or making a group project feel welcoming.",
    tip: "Do one small kind thing for someone this week, and one for yourself.",
    ease: "If you'd like more of it, a short message to a friend is a small place to start.",
  },
  Leadership: {
    what: "Organising people and taking the lead when a group needs direction.",
    student: "Useful in group work and societies, and for getting a house or team to actually decide something.",
    tip: "Offer to organise one small thing this week, like a study slot or a meal, and let others weigh in.",
    ease: "If you'd like more of it, suggesting a time or place in a group chat is an easy start.",
  },
  Fairness: {
    what: "Treating people equally and giving everyone a fair go.",
    student: "Shows in group projects and flat rules, and in noticing when someone is left out.",
    tip: "Notice one moment this week where someone isn't getting a fair share of airtime, and make room.",
    ease: "If you'd like more of it, notice whose voice is quiet in your next group conversation.",
  },
  Humour: {
    what: "Lightening the mood and making people laugh.",
    student: "Helps in tense study groups, awkward first weeks and the long stretch before deadlines.",
    tip: "Share something that made you laugh with someone who might need it today.",
    ease: "If you'd like more of it, share one light moment with a friend this week.",
  },
  Bravery: {
    what: "Speaking up or acting even when it feels a bit scary.",
    student: "Shows in asking for help, raising a hand in a seminar, or having the awkward conversation.",
    tip: "Pick one small thing you've been putting off because it feels a bit scary, and do the first step.",
    ease: "If you'd like more of it, pick the smallest scary thing, like sending one message you've delayed.",
  },
  "Love of learning": {
    what: "Enjoying learning new things for their own sake.",
    student: "Makes classes feel less like chores and gives you energy for topics nobody set.",
    tip: "Set aside half an hour this week for something you want to learn that nobody assigned.",
    ease: "If you'd like more of it, follow one video or article on something you enjoy, not something assigned.",
  },
  Gratitude: {
    what: "Noticing and appreciating the good things in your life.",
    student: "Helps you spot what's going okay in a hard week, and thank the people who helped.",
    tip: "Tonight, name three things that went okay today, however small. Thank one person for something.",
    ease: "If you'd like more of it, jot down one thing that went okay at the end of each day.",
  },
  Teamwork: {
    what: "Working well with others and enjoying being part of a group.",
    student: "Makes group assignments, labs and sport easier, and helps you build a circle you can rely on.",
    tip: "Ask someone to study or work alongside you this week, even for just an hour.",
    ease: "If you'd like more of it, ask one classmate to compare notes.",
  },
  Hope: {
    what: "Staying hopeful that things will work out.",
    student: "Helps you carry on after a bad grade or a rough week, and plan for what's next.",
    tip: "Write down one thing you're looking forward to in the next month, and one small step toward it.",
    ease: "If you'd like more of it, picture next month going a little better and note one thing that would help.",
  },
};

export const TRAIT_INFO: Record<string, DimInfo> = {
  Openness: {
    what: "How much you enjoy new ideas, new experiences and imagining things differently.",
    student: "Shapes the courses you pick, how you take to unfamiliar places and how you handle a surprise.",
    tip: "Try one thing that's new to you this week: a different route, a different club, or a different kind of music.",
    ease: "If you'd like more of it, try one small change to a routine this week.",
  },
  Conscientiousness: {
    what: "How organised you are, and how reliably you follow through on plans.",
    student: "Shows in deadlines, study routines and whether the plan you make on Sunday survives Wednesday.",
    tip: "Pick the one plan you most want to keep this week and protect a fixed slot for it. Leave one slot empty on purpose.",
    ease: "If you'd like more of it, choose one thing for tomorrow and write it down tonight.",
  },
  Extraversion: {
    what: "How much energy you get from being around people and starting conversations.",
    student: "Shapes how you meet people, how you like to study and what a recharging evening looks like.",
    tip: "Make a plan with someone this week, and schedule some quiet time afterwards so you aren't running on empty.",
    ease: "If you'd like more of it, say hello first to one person this week. Quiet is a fine way to be too.",
  },
  Warmth: {
    what: "How much you care about other people's feelings and assume the best of them.",
    student: "Shows in friendships, flat life and group work, and in how easily people open up to you.",
    tip: "Check in with one person this week. Then ask yourself what you'd say to a friend who felt what you feel.",
    ease: "If you'd like more of it, ask one person how they're really doing and listen to the answer.",
  },
  Steadiness: {
    what: "How calm you stay under pressure, and how quickly small setbacks pass.",
    student: "Shows around exams, feedback and last-minute changes. It's a style, not a verdict on you.",
    tip: "Notice what helps you stay level under pressure and write it down, so you can reach for it in busy weeks.",
    ease: "If you'd like more calm in busy weeks, a few slow breaths before a task is an easy start.",
  },
};

export const VALUE_INFO: Record<string, DimInfo> = {
  Adventure: {
    what: "A pull toward new experiences, and trying things without a guarantee.",
    student: "Shows in how you spend a free weekend, the trips you want and the clubs you try.",
    tip: "Plan one small new thing this week, like a place or a club you haven't tried.",
    ease: "If you'd like more of it, try a different route home or a new place for lunch.",
  },
  Security: {
    what: "A preference for stability, a clear plan and solid ground.",
    student: "Shows in how you handle money and routines, and in big choices like where to live or what to study next.",
    tip: "Name one part of your week you can keep steady, and protect it on the busy days.",
    ease: "If you'd like more of it, a simple routine like a fixed bedtime adds ground underfoot.",
  },
  Connection: {
    what: "Putting close relationships first.",
    student: "Shows in who you make time for and what makes a place feel like home.",
    tip: "Make time for one person who matters this week, with phones away.",
    ease: "If you'd like more of it, a short message to someone you miss is a start.",
  },
  Achievement: {
    what: "Wanting to accomplish things and rise to a challenge.",
    student: "Shows in how you set goals, how much results matter to you and what you push for.",
    tip: "Pick one goal for this week that's yours, and notice when you've done it before moving to the next.",
    ease: "If you'd like more of it, set one small target for today and tick it off.",
  },
  Freedom: {
    what: "Wanting to choose for yourself and do things your own way.",
    student: "Shows in how you like to study, which options you pick and how you feel about fixed routines.",
    tip: "Choose one thing this week purely your own way, and notice how it feels.",
    ease: "If you'd like more of it, pick one decision this week that's yours alone.",
  },
  Growth: {
    what: "Wanting to learn, improve and become more than you are now.",
    student: "Shows in the skills you pick up, and in treating mistakes as practice.",
    tip: "Pick one skill or topic to practise for twenty minutes, and treat the wobbly bits as part of it.",
    ease: "If you'd like more of it, ask someone how they learned something you admire.",
  },
};

export const MOOD_COPY: Record<string, { insight: string; tip: string }> = {
  Bright: {
    insight: "Today felt bright. Worth noticing what helped, so you can come back to it.",
    tip: "Take a moment to name one thing that helped today.",
  },
  Steady: {
    insight: "A steady day. Not everything has to be exciting to be good.",
    tip: "Keep one routine that's working, like a regular meal or a short walk.",
  },
  Tangled: {
    insight: "Tangled can mean a lot is on your mind at once.",
    tip: "Write down the three things on your mind, then pick the smallest one.",
  },
  Heavy: {
    insight: "A heavy day is worth taking seriously, and it's fine to say so.",
    tip: "Tell one person today how it's been, or book a time with a counselor.",
  },
  Tender: {
    insight: "Tender days are often the ones when something matters a lot to you.",
    tip: "Go gently today: one small comfort, like a warm drink or a message to someone safe.",
  },
  Wired: {
    insight: "Wired can mean lots of energy with nowhere to put it.",
    tip: "Try ten minutes of movement or a slow walk to give the energy somewhere to go.",
  },
};

export type ProfileKind = "strengths" | "bigfive" | "values";

const INFO_BY_KIND: Record<ProfileKind, Record<string, DimInfo>> = {
  strengths: STRENGTH_INFO,
  bigfive: TRAIT_INFO,
  values: VALUE_INFO,
};

export function dimInfo(kind: string, name: string): DimInfo | undefined {
  return INFO_BY_KIND[kind as ProfileKind]?.[name];
}

/** Which result kind a stored quiz title is, or null for anything else. */
export function kindForTitle(title?: string | null): ProfileKind | "mood" | null {
  switch ((title ?? "").trim().toLowerCase()) {
    case "signature strengths": return "strengths";
    case "personality profile": return "bigfive";
    case "what matters most": return "values";
    case "mood snapshot": return "mood";
    default: return null;
  }
}

const join = (names: string[]) =>
  names.length <= 1 ? names[0] ?? "" : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

export interface Feedback { insights: string[]; tip: string }

/**
 * "What stood out" and "Try this next" without the AI. Built from where the
 * student's own dimensions sit: the top one decides the tip, the top group and
 * the lowest group decide the lines. Ties are said out loud.
 */
export function fallbackFeedback(
  kind: ProfileKind,
  scores: Record<string, number> | undefined,
  opts: { topN?: number; levels?: string[][] } = {},
): Feedback | null {
  if (!scores || !Object.keys(scores).length) return null;
  const ranked = rankProfile(scores);
  const info = INFO_BY_KIND[kind];
  const label = kind === "strengths" ? "strengths" : kind === "bigfive" ? "traits" : "values";

  if (ranked.every((r) => r.tier === "level")) {
    return {
      insights: [
        `All your ${label} sit level, so there's no single one that leads. That's a real answer, not a gap.`,
        "Retaking on a different day can show a different picture.",
      ],
      tip: "Pick whichever one you'd most like to use this week, and try it once.",
    };
  }

  const insights: string[] = [];
  const top = ranked[0];
  const topGroup = ranked.filter((r) => r.score === top.score);
  const known = (n: string) => info[n];
  const manualLevel = opts.levels?.find((g) => g.includes(top.name));
  const level = manualLevel ?? (topGroup.length > 1 ? topGroup.map((g) => g.name) : null);

  if (level && level.length > 1) {
    insights.push(`${join(level)} sit level at the top for you, so there's no single standout. All of them are worth leaning on.`);
  } else {
    const t = known(top.name);
    insights.push(`${top.name} ${TIER_PHRASE.high} for you.${t ? ` ${t.student}` : ""}`);
  }

  const second = ranked.find((r) => r.rank > top.rank && r.tier !== "low");
  if (second && !(level && level.length > 1) && ranked.length > 2) {
    insights.push(`${second.name} comes next.`);
  }

  const lowest = [...ranked].reverse().find((r) => r.tier === "low") ?? null;
  if (lowest) {
    const lowGroup = ranked.filter((r) => r.score === lowest.score).map((r) => r.name);
    const e = known(lowest.name);
    insights.push(
      lowGroup.length > 1
        ? `${join(lowGroup)} get less of your attention right now. That's not a flaw, just where your focus sits at the moment.`
        : `${lowest.name} ${TIER_PHRASE.low}. That's not a flaw, just where your focus sits.${e ? ` ${e.ease}` : ""}`,
    );
  }

  const cut = opts.topN ? levelAtCut(ranked, opts.topN) : null;
  if (cut) {
    insights.push(`${join(cut)} sit level for the last place in your top ${opts.topN}, so which one is shown is only the order they were asked in.`);
  }

  const topInfo = known(top.name);
  return { insights, tip: topInfo?.tip ?? "Pick one thing from your top group and try it once this week." };
}

/** Same, for the mood picture. */
export function fallbackMood(label?: string): Feedback | null {
  const m = label ? MOOD_COPY[label] : undefined;
  return m ? { insights: [m.insight], tip: m.tip } : null;
}

export type { RankedDim };
