/**
 * The shared vocabulary.
 *
 * Everything else in the app — the model, the workflow, the screen — is written
 * against this file and nothing in it is owned by one of them. If a shape here is
 * wrong it gets fixed here once, for everybody, rather than worked around twice.
 */

/**
 * The three ways adherence actually fails.
 *
 * Not laziness. A legitimate collision, a broken context, and the day after the
 * first miss. One park in the run per archetype, in this order.
 */
export const ARCHETYPES = ["collision", "context-break", "first-miss"] as const;
export type Archetype = (typeof ARCHETYPES)[number];

/** Which day each park lands on. Days are 1-indexed, as a person counts them. */
export const PARK_DAYS: Record<Archetype, number> = {
  collision: 4,
  "context-break": 12,
  "first-miss": 23,
};

/** How many days a rehearsal simulates. */
export const RUN_DAYS = 30;

/**
 * The named tactics a choice can map to. The delta each one carries lives in
 * `resolve.ts`, because the numbers are the model's business, not the UI's.
 *
 * These are not good/bad. `renegotiate` is sometimes the correct answer and the
 * copy says so; `fresh-start` is the trap that looks like discipline.
 */
export const TACTICS = [
  "avoidance",
  "floor",
  "re-anchor",
  "fresh-start",
  "renegotiate",
] as const;
export type Tactic = (typeof TACTICS)[number];

/** One option on a decision card. Three per obstacle, always. */
export interface Option {
  /** Stable within an obstacle: "a" | "b" | "c". The event carries this, not the label. */
  key: string;
  /** What the person taps. Second person, under ~90 characters. */
  label: string;
  tactic: Tactic;
}

/** One obstacle, written for this person's life rather than in general. */
export interface Obstacle {
  archetype: Archetype;
  day: number;
  /** Second person, one or two sentences. The thing that will actually happen. */
  prose: string;
  options: Option[];
}

/** What the person chose at a park — or, when `timedOut`, what they didn't. */
export interface Choice {
  day: number;
  archetype: Archetype;
  key: string;
  tactic: Tactic;
  /** Walking away is an answer. It scores as avoidance and the copy admits it. */
  timedOut?: boolean;
}

/** One simulated day. */
export interface Day {
  /** 1-indexed. */
  day: number;
  /** 0-100, clamped. */
  resolve: number;
  /** The change applied on this day, decay and any choice together. */
  delta: number;
  /** One line of what happened. */
  texture: string;
  /** True on the three park days. */
  parked: boolean;
}

/** Everything the scribe writes, in one call, before the run starts advancing. */
export interface Script {
  /** Exactly three, one per archetype, in ARCHETYPES order. */
  obstacles: Obstacle[];
  /** Exactly RUN_DAYS one-liners. Index 0 is day 1. */
  textures: string[];
  /** The goal rewritten with a cue baked in. */
  secondDraft: string;
}

/** The optional context a person gives about their life. All of it optional. */
export interface Chips {
  who?: "student" | "working" | "both";
  home?: "family" | "alone" | "hostel" | "pg";
  eats?: "commute" | "shifts" | "placements" | "caregiving" | "nothing";
}

export interface Verdict {
  survived: boolean;
  /** The first day resolve crossed zero, or null if it never did. */
  brokeOnDay: number | null;
  finalResolve: number;
}
