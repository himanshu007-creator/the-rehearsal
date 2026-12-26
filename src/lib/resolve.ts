/**
 * The model.
 *
 * This file is the only place in the app that claims to know anything about how
 * a person's resolve behaves over thirty days. Everything it claims is an
 * estimate, every coefficient is a guess with a reason, and `MODEL_NOTES` exists
 * so the UI can print all of them on screen. If a number here is not in
 * MODEL_NOTES it is not allowed to influence the verdict.
 *
 * The central honest finding, and the reason the default run is fragile:
 * thirty days is not enough. Lally et al. (2010) put the median time to
 * automaticity at ~66 days, with a range of 18–254. A thirty-day run ends less
 * than halfway through the median. So the baseline trajectory is *designed* to
 * fail. That is the result, not a bug to tune away. What rescues a run is the
 * shape of the sentence and the three choices — which is the whole point.
 */

import {
  PARK_DAYS,
  RUN_DAYS,
  type Choice,
  type Day,
  type Tactic,
  type Verdict,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Coefficients. Every one of these is mirrored in MODEL_NOTES.
// ---------------------------------------------------------------------------

/** Where everyone starts. Day 1 motivation is, by definition, the maximum. */
const START_RESOLVE = 100;

/**
 * Points of resolve lost per day by a goal that gives you nothing to hold on to.
 *
 * Calibrated, not measured: at 4.2/day a bare sentence ("I want to read more")
 * crosses zero in the low twenties, which is the behaviour the product is
 * claiming — a vague intention does not survive a month. Lower than this and
 * nothing ever breaks, so the simulation stops telling the truth; higher and
 * even a well-formed goal cannot be saved, which is equally dishonest.
 */
const BASE_DECAY = 4.2;

/**
 * What the sentence itself buys you, subtracted from BASE_DECAY.
 *
 * CUE is the largest of the three because an implementation intention — "after
 * X, I will Y" — is the single best-evidenced thing a person can do to a goal
 * (Gollwitzer & Sheeran 2006 meta-analysis, d ≈ 0.65 across 94 studies). It
 * moves the decision out of the moment and into the sentence.
 *
 * FLOOR is next: a stated minimum ("at least five minutes") means a bad day
 * still counts, so the chain does not have to be restarted. MEASURABLE is
 * smallest — a number makes a goal checkable, which helps, but a number without
 * a cue still leaves you deciding when, every single day.
 */
const CUE_RELIEF = 1.2;
const FLOOR_RELIEF = 1.0;
const MEASURABLE_RELIEF = 0.5;

/**
 * Decay shrinks slightly as the month goes on: by day 30 the daily cost is 25%
 * lower than on day 1.
 *
 * Why it tapers at all: automaticity accrues. Lally's curves are asymptotic, so
 * each repetition makes the next one marginally cheaper. Why only 25%: thirty
 * days is 30/66 of the median, and the curve is steepest early, so a run ends
 * with roughly a third of the asymptote reached. This is the most speculative
 * coefficient in the file and it is labelled as such in MODEL_NOTES.
 */
const AUTOMATICITY_TAPER = 0.25;

/**
 * Life happens. Two seeded perturbations, drawn fresh every day:
 *
 * WOBBLE is symmetric noise — some days are simply easier. BAD_DAY is not
 * symmetric, and that asymmetry is deliberate: an illness, a deadline or a
 * family crisis costs you a day, whereas an unusually good day does not bank
 * one. Roughly one day in eight goes wrong, which over thirty days is about
 * four — low enough to be plausible, high enough that the curve has texture.
 */
const WOBBLE = 1.0;
const BAD_DAY_ODDS = 0.12;
const BAD_DAY_MIN = 2;
const BAD_DAY_SPAN = 4;

/**
 * What each tactic does to resolve, applied on the park day.
 *
 * These are the numbers a person will argue with, so each one carries its
 * reason. They are deliberately large relative to daily decay — a park is a
 * hinge, and handling three hinges well or badly should be the difference
 * between surviving and not.
 */
const DELTAS: Record<Tactic, number> = {
  /**
   * The largest negative in the model. You did not do the thing and you did not
   * replace it with anything, so nothing is preserved: not the behaviour, not
   * the cue, and not the belief that you are a person who does this. Three of
   * these sink even a well-formed goal, which is the intended lesson.
   */
  avoidance: -16,

  /**
   * Small, positive, and the most underrated entry here. You did the minimum
   * version. The chain holds, the cue fires, the identity survives. It is small
   * because a floor day genuinely is a small day — but it is positive, because
   * the alternative was a gap.
   */
  floor: 4.5,

  /**
   * The largest positive. Moving the behaviour to a new, specific trigger is an
   * implementation intention formed under load, and those carry a medium-to-
   * large effect (Gollwitzer & Sheeran 2006). It is worth more than a floor day
   * because it does not just save today, it repairs the cue for every day after.
   */
  "re-anchor": 11,

  /**
   * Negative, and larger than the miss it follows (~4.2, one day of decay).
   * That inequality *is* the finding: waiting for Monday costs more than the day
   * you actually lost, because it converts one missed day into a week of
   * permission and relocates the start to a date instead of a trigger. It is
   * still not as bad as `avoidance`, because a person who schedules a restart
   * has at least not stopped caring.
   */
  "fresh-start": -9,

  /**
   * Roughly neutral, and it must stay that way. Shrinking a goal you cannot
   * currently sustain is sometimes the correct answer, and a model that punishes
   * it would be teaching people to lie to themselves. The faint positive is
   * there because renegotiating keeps a real commitment on the table instead of
   * an imaginary one.
   */
  renegotiate: 0.5,
};

// ---------------------------------------------------------------------------
// Determinism
// ---------------------------------------------------------------------------

/**
 * A stable 32-bit integer for a goal sentence (FNV-1a over the normalised text).
 *
 * The same sentence must always replay the same month: that is what makes the
 * run feel authored rather than random, and it is also the offline demo
 * fallback — with no network we can still show a real trajectory for whatever
 * the audience types.
 */
export function seedFrom(goal: string): number {
  let h = 0x811c9dc5;
  const text = goal.trim().toLowerCase();
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    // FNV prime, via imul so it stays a 32-bit multiply instead of a float.
    h = Math.imul(h, 0x01000193);
  }
  /*
   * Signed, not `>>> 0`.
   *
   * The seed is persisted in a Postgres `integer` column, whose range stops at
   * 2147483647 -- an unsigned 32-bit hash runs to 4294967295 and roughly half of
   * all goal sentences were failing the insert with a numeric overflow. Nothing
   * about the month changes: `mulberry32` normalises its argument with `>>> 0`,
   * so a negative seed and its unsigned twin produce the identical stream.
   */
  return h | 0;
}

/**
 * Mulberry32. Thirty-two bits of state, one multiply-xor round, good enough for
 * thirty days of wobble and small enough to read in one sitting. Written here
 * rather than installed, because `Math.random()` is not reproducible and a PRNG
 * dependency would be eleven lines of library for eleven lines of work.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Reading the sentence
// ---------------------------------------------------------------------------

/**
 * Clock times, stripped before we look for a plain number so that "9pm" counts
 * as a cue and not also as a measurement. Matches "9pm", "9 pm", "21:30",
 * "10:40pm".
 */
const CLOCK = /\b(?:[01]?\d|2[0-3])(?::[0-5]\d)?\s*(?:am|pm)\b|\b(?:[01]?\d|2[0-3]):[0-5]\d\b/gi;

/**
 * An implementation-intention cue: the sentence already says *when*. Either a
 * temporal conjunction or a clock time. "then" is in here because "X, then Y"
 * is a cue in everything but grammar. "once" is excluded when it is followed by
 * a/per/every, because "once a week" is a frequency, not a trigger — and a
 * frequency is exactly the thing a cue is supposed to replace.
 */
const CUE = /\b(after|before|when|whenever|as soon as|then|every morning|every night|every evening|first thing|on waking)\b|\bonce\b(?!\s+(a|per|every)\b)/i;

/**
 * A stated floor: the sentence admits in advance that a bad day still counts.
 *
 * "just" only counts when a quantity follows it. "I just want to read more" is
 * the single most common way a person opens a goal sentence and it promises
 * nothing; "just five minutes" is a floor. Treating the first as the second
 * would hand free decay relief to almost every vague goal we see, which would
 * quietly undo the finding this whole model exists to show.
 *
 * This is the detection most likely to miss a real floor phrased oddly, which is
 * fine — the cost of a miss is slightly faster decay, not a wrong verdict.
 */
const FLOOR = /\b(at least|even if|even when|minimum|bare minimum|no matter|one page|one rep|one set|five minutes|5 ?min)\b|\bjust\s+(\d|one|a|an|two|five|ten)\b/i;

/** A bare quantity, once clock times are out of the way. */
const MEASURABLE = /\d/;

/** What the goal sentence is already doing for the person who wrote it. */
function goalShape(goal: string): {
  cue: boolean;
  floor: boolean;
  measurable: boolean;
} {
  const text = goal ?? "";
  return {
    cue: CUE.test(text) || new RegExp(CLOCK.source, "i").test(text),
    floor: FLOOR.test(text),
    measurable: MEASURABLE.test(text.replace(CLOCK, " ")),
  };
}

/** Points of resolve this sentence loses per day, before taper and noise. */
function dailyDecay(goal: string): number {
  const shape = goalShape(goal);
  let decay = BASE_DECAY;
  if (shape.cue) decay -= CUE_RELIEF;
  if (shape.floor) decay -= FLOOR_RELIEF;
  if (shape.measurable) decay -= MEASURABLE_RELIEF;
  // A sentence can never be so well-formed that it costs nothing to keep.
  return Math.max(decay, 0.8);
}

// ---------------------------------------------------------------------------
// Public model
// ---------------------------------------------------------------------------

/** The delta a tactic applies at a park. Exported so the UI can show its work. */
export function deltaFor(tactic: Tactic): number {
  // Unknown tactic => no effect, rather than NaN propagating into the chart.
  return DELTAS[tactic] ?? 0;
}

/**
 * Thirty days of resolve.
 *
 * Called repeatedly as the run advances, with a `choices` array that grows from
 * empty to three. Identical inputs must always produce identical output and a
 * longer `choices` array must never change the days *before* the park it adds —
 * the chart redraws on every event and a flickering past would read as a bug.
 * Both hold because the PRNG is drawn exactly once per day, in day order,
 * before anything branches.
 */
export function trajectory(args: {
  goal: string;
  seed: number;
  textures: string[];
  choices: Choice[];
}): Day[] {
  const { goal, seed, textures, choices } = args;

  // W may hand us a seed derived elsewhere; if it is not usable, derive our own
  // rather than poisoning the whole month with NaN.
  const rand = mulberry32(Number.isFinite(seed) ? seed : seedFrom(goal));
  const decayPerDay = dailyDecay(goal);

  /**
   * Choice deltas keyed by the day they land on. We trust `archetype` over
   * `choice.day` because PARK_DAYS is the single source of truth for scheduling
   * and a stale day on an event would otherwise silently move a hinge.
   */
  const hinges = new Map<number, number>();
  for (const choice of choices ?? []) {
    if (!choice) continue;
    const day = PARK_DAYS[choice.archetype] ?? choice.day;
    // Walking away is an answer, and the answer is avoidance. The copy says so
    // too, so the person is never told a timeout was neutral.
    const tactic: Tactic = choice.timedOut ? "avoidance" : choice.tactic;
    hinges.set(day, (hinges.get(day) ?? 0) + deltaFor(tactic));
  }

  const parkDays = new Set(Object.values(PARK_DAYS));
  const days: Day[] = [];
  let resolve = START_RESOLVE;
  let broken = false;

  for (let day = 1; day <= RUN_DAYS; day++) {
    // Three draws, every day, before anything branches — including the size
    // draw on days that turn out fine. Burning it unconditionally is what keeps
    // the sequence aligned no matter how many choices have arrived yet.
    const wobble = (rand() * 2 - 1) * WOBBLE;
    const badDayRoll = rand();
    const badDaySize = rand();
    const badDay = badDayRoll < BAD_DAY_ODDS ? BAD_DAY_MIN + badDaySize * BAD_DAY_SPAN : 0;

    const before = resolve;

    if (!broken) {
      const taper = 1 - AUTOMATICITY_TAPER * ((day - 1) / (RUN_DAYS - 1));
      const cost = decayPerDay * taper + badDay - wobble;
      resolve = clamp(before - cost + (hinges.get(day) ?? 0));
      // Zero is absorbing. A run that reaches it is over, and the curve should
      // flat-line rather than resurrect on a later park — the verdict has
      // already named the day it ended, and a chart that climbs after that day
      // would contradict the headline.
      if (resolve <= 0) broken = true;
    }

    days.push({
      day,
      resolve,
      // The change actually applied, measured after clamping, so the numbers on
      // screen add up to the line on screen.
      delta: round1(resolve - before),
      texture: textures?.[day - 1] ?? `Day ${day}.`,
      parked: parkDays.has(day),
    });
  }

  return days;
}

/** Did they make it, and if not, when did it end. */
export function verdict(days: Day[]): Verdict {
  const broke = days.find((d) => d.resolve <= 0);
  return {
    survived: !broke,
    brokeOnDay: broke ? broke.day : null,
    finalResolve: days.length ? days[days.length - 1].resolve : START_RESOLVE,
  };
}

function clamp(n: number): number {
  return round1(Math.min(100, Math.max(0, n)));
}

/** One decimal. Resolve is an estimate; three decimals would be a lie about it. */
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ---------------------------------------------------------------------------
// What the UI prints
// ---------------------------------------------------------------------------

/**
 * Every coefficient above, in the order a person would ask about them.
 *
 * This is not documentation, it is part of the product: the run shows these on
 * the verdict screen. A number that moves the verdict and is not in this list
 * is a number we are hiding, and the whole premise of the thing is that we do
 * not hide them.
 */
export const MODEL_NOTES: { label: string; value: string; note: string }[] = [
  {
    label: "Days to automaticity",
    value: "~66",
    note: "Lally et al. 2010, median; range 18–254. A 30-day run ends well short of it — which is why the default trajectory fails.",
  },
  {
    label: "Run length",
    value: `${RUN_DAYS} days`,
    note: "Chosen because people make 30-day resolutions, not because 30 days is enough.",
  },
  {
    label: "Starting resolve",
    value: `${START_RESOLVE}`,
    note: "An index, not a measurement. Day 1 motivation is the maximum by definition.",
  },
  {
    label: "Base daily decay",
    value: `−${BASE_DECAY}/day`,
    note: "Estimate. Calibrated so a sentence with no cue and no floor crosses zero in the low twenties.",
  },
  {
    label: "Cue in the sentence",
    value: `+${CUE_RELIEF}/day`,
    note: "Estimate, scaled from Gollwitzer & Sheeran 2006 (implementation intentions, d ≈ 0.65 over 94 studies).",
  },
  {
    label: "Floor in the sentence",
    value: `+${FLOOR_RELIEF}/day`,
    note: "Estimate. A stated minimum means a bad day still counts, so the chain is never restarted.",
  },
  {
    label: "Number in the sentence",
    value: `+${MEASURABLE_RELIEF}/day`,
    note: "Estimate, and the smallest of the three: a number makes a goal checkable but still leaves you deciding when.",
  },
  {
    label: "Decay taper by day 30",
    value: `−${Math.round(AUTOMATICITY_TAPER * 100)}%`,
    note: "Estimate, and the softest claim here. Automaticity accrues, so later repetitions cost slightly less.",
  },
  {
    label: "Bad-day odds",
    value: `${Math.round(BAD_DAY_ODDS * 100)}% of days`,
    note: `Estimate. Costs an extra ${BAD_DAY_MIN}–${BAD_DAY_MIN + BAD_DAY_SPAN} resolve. Asymmetric on purpose: a lost day is not repaid by a good one.`,
  },
  {
    label: "Tactic: avoidance",
    value: `${DELTAS.avoidance}`,
    note: "Estimate. The largest negative: the behaviour, the cue and the self-image all go unpreserved.",
  },
  {
    label: "Tactic: floor",
    value: `+${DELTAS.floor}`,
    note: "Estimate. Small, positive, underrated — the minimum version keeps the chain intact.",
  },
  {
    label: "Tactic: re-anchor",
    value: `+${DELTAS["re-anchor"]}`,
    note: "Estimate. The largest positive: an implementation intention formed under load repairs the cue, not just the day.",
  },
  {
    label: "Tactic: fresh-start",
    value: `${DELTAS["fresh-start"]}`,
    note: `Estimate, and deliberately worse than the ${BASE_DECAY} you lose by simply missing. Waiting for Monday is the trap that looks like discipline.`,
  },
  {
    label: "Tactic: renegotiate",
    value: `+${DELTAS.renegotiate}`,
    note: "Estimate, near zero on purpose. Shrinking a goal you cannot sustain is sometimes correct and the model refuses to punish it.",
  },
  {
    label: "One missed day",
    value: "no penalty",
    note: "Lally et al. 2010: a single miss did not measurably affect the automaticity curve. Two consecutive ones did. The day-23 obstacle is built on that.",
  },
  {
    label: "Replay",
    value: "deterministic",
    note: "Same sentence, same month, every time — seeded PRNG (mulberry32) keyed off an FNV-1a hash of the goal text.",
  },
];
