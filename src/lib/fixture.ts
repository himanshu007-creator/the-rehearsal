/**
 * A rehearsal with no database behind it.
 *
 * Not a hand-written mock. The months in here are produced by the real model —
 * `fallbackScript` for the prose, `trajectory` for the curve, `verdict` for the
 * ruling — so a fixture can never drift from what the product actually does.
 * The only thing this file invents is the two goal sentences.
 *
 * It also declares `Pulse`, the shape the screen reads out of
 * `/api/pulse/[id]`. That lives here because this file is the thing that proves
 * the shape renders.
 *
 * Reachable at `/rehearsal/anything?state=running|parked|survived|broke`. That
 * is how every state gets eyeballed, and the fallback if the workflow is wedged
 * when thirty phones point at this.
 */

import { fallbackScript } from "@/lib/obstacles";
import { seedFrom, trajectory, verdict as ruleOn } from "@/lib/resolve";
import {
  PARK_DAYS,
  type Choice,
  type Day,
  type Obstacle,
  type Verdict,
} from "@/lib/types";

/* ------------------------------------------------------------------ *
 * The wire shape
 * ------------------------------------------------------------------ */

/**
 * One poll of `/api/pulse/[id]`, as the screen understands it.
 *
 * A projection of the route's JSON, not a copy: the route also returns `id`,
 * `of`, `scriptSource` and `decisions`, which nothing on screen reads. Narrowing
 * here means the stage can't quietly start depending on a field by accident.
 */
export interface Pulse {
  /**
   * Collapsed to three words by `normalizePulse`. The route says "running",
   * "parked" or "ruled"; the screen only has three behaviours, and keeping the
   * translation in one function means the API can rename a status without a
   * change to any component.
   */
  status: "running" | "parked" | "done";
  /** Days the run has actually lived. 0 before the first beat. */
  currentDay: number;
  /** The person's own sentence, so the stage can hold it the whole month. */
  goal: string;
  /** All three, from day one — the ribbon marks the stops before they arrive. */
  obstacles: Obstacle[];
  /** The park that is open right now, straight from the route. Null otherwise. */
  awaiting: Obstacle | null;
  /** Days so far, each carrying its own texture. The route calls this `days`. */
  trajectory: Day[];
  /** Null until the run is ruled. Its arrival is what stops the poll. */
  verdict: Verdict | null;
  /** The rewritten goal. Arrives inside the verdict, surfaced flat here. */
  secondDraft: string | null;
  /** What they picked at each park. Empty until the first one is answered. */
  decisions: Choice[];
}

/**
 * Coerce whatever the route actually sent into a `Pulse`. Never throws.
 *
 * Validating with zod would be stricter and worse. The correct failure mode for
 * a cosmetic poll is to degrade — a missing trajectory draws an empty ribbon, an
 * unrecognised status reads as running — not to white-screen someone's phone
 * mid-demo because a column came back null.
 */
export function normalizePulse(raw: unknown, fallbackGoal = ""): Pulse {
  const r = (raw ?? {}) as Record<string, unknown>;

  const v = r.verdict as Record<string, unknown> | null | undefined;
  // `survived` is `boolean | null` in the row, so presence is tested on the
  // object rather than on that field being a real boolean.
  const verdict: Verdict | null =
    v && typeof v === "object"
      ? {
          survived: !!v.survived,
          brokeOnDay: typeof v.brokeOnDay === "number" ? v.brokeOnDay : null,
          finalResolve: typeof v.finalResolve === "number" ? v.finalResolve : 0,
        }
      : null;

  const word = String(r.status ?? "running").toLowerCase();
  const status: Pulse["status"] = verdict
    ? "done"
    : word.includes("park") || word.includes("wait")
      ? "parked"
      : word.includes("ruled") || word.includes("done")
        ? "done"
        : "running";

  // The route names it `days`; `trajectory` is accepted too so a rename on
  // either side is survivable.
  const rawDays = Array.isArray(r.days)
    ? r.days
    : Array.isArray(r.trajectory)
      ? r.trajectory
      : [];
  const days = (rawDays as Day[]).filter((d) => d && typeof d.day === "number");

  return {
    status,
    // The trajectory's length beats the column when they disagree: the screen
    // can only draw days it has numbers for.
    currentDay: Math.max(
      days.length,
      typeof r.currentDay === "number" ? r.currentDay : 0,
    ),
    goal: typeof r.goal === "string" && r.goal ? r.goal : fallbackGoal,
    obstacles: Array.isArray(r.obstacles)
      ? (r.obstacles as Obstacle[]).filter((o) => o && typeof o.day === "number")
      : [],
    decisions: Array.isArray(r.decisions)
      ? (r.decisions as Choice[]).filter((c) => c && typeof c.day === "number")
      : [],
    awaiting:
      r.awaiting && typeof (r.awaiting as Obstacle).day === "number"
        ? (r.awaiting as Obstacle)
        : null,
    trajectory: days,
    verdict,
    secondDraft:
      typeof v?.secondDraft === "string"
        ? v.secondDraft
        : typeof r.secondDraft === "string"
          ? r.secondDraft
          : null,
  };
}

/* ------------------------------------------------------------------ *
 * Two months, both real
 * ------------------------------------------------------------------ */

/**
 * The sentence that fails. Bare intention: no cue, no floor, no number, so the
 * model drains it at close to the full base rate and it hits zero on day 20 —
 * then flat-lines, because zero is absorbing.
 */
const BROKE_GOAL = "I want to stop checking Slack in bed";

/**
 * The sentence that holds, barely. A floor and a number but no cue, answered
 * with a floor, a re-anchor and a floor: it ends the month at about a third of
 * where it started, which is what holding actually looks like.
 */
const HELD_GOAL = "I want to read at least 10 pages a day";

const HELD_CHOICES: Choice[] = [
  { day: PARK_DAYS.collision, archetype: "collision", key: "b", tactic: "floor" },
  {
    day: PARK_DAYS["context-break"],
    archetype: "context-break",
    key: "c",
    tactic: "re-anchor",
  },
  {
    day: PARK_DAYS["first-miss"],
    archetype: "first-miss",
    key: "b",
    tactic: "floor",
  },
];

function month(goal: string, choices: Choice[]) {
  const script = fallbackScript(goal);
  const days = trajectory({
    goal,
    seed: seedFrom(goal),
    textures: script.textures,
    choices,
  });
  return { goal, script, days, choices };
}

const HELD = month(HELD_GOAL, HELD_CHOICES);
const BROKE = month(BROKE_GOAL, []);
// Mid-run the person has answered day four and nothing after it, so the curve
// behind a day-twelve park must only carry that one hinge.
const MIDRUN = month(HELD_GOAL, HELD_CHOICES.slice(0, 1));

/** The states worth looking at, each reachable by `?state=`. */
export type FixtureState = "running" | "parked" | "survived" | "broke";

const FIXTURE_STATES: FixtureState[] = [
  "running",
  "parked",
  "survived",
  "broke",
];

export function isFixtureState(v: unknown): v is FixtureState {
  return FIXTURE_STATES.includes(v as FixtureState);
}

export function fixturePulse(state: FixtureState): Pulse {
  if (state === "parked") {
    const day = PARK_DAYS["context-break"];
    return {
      status: "parked",
      currentDay: day,
      goal: MIDRUN.goal,
      obstacles: MIDRUN.script.obstacles,
      awaiting:
        MIDRUN.script.obstacles.find((o) => o.day === day) ??
        MIDRUN.script.obstacles[1],
      trajectory: MIDRUN.days.slice(0, day),
      verdict: null,
      secondDraft: null,
      decisions: MIDRUN.choices,
    };
  }

  if (state === "running") {
    // Between the second and third park: the ribbon is half-soaked and the bar
    // has visibly drained, which is the state most of the demo is spent in.
    const day = 17;
    return {
      status: "running",
      currentDay: day,
      goal: MIDRUN.goal,
      obstacles: MIDRUN.script.obstacles,
      awaiting: null,
      trajectory: MIDRUN.days.slice(0, day),
      verdict: null,
      secondDraft: null,
      decisions: MIDRUN.choices,
    };
  }

  const m = state === "survived" ? HELD : BROKE;
  return {
    status: "done",
    currentDay: m.days.length,
    goal: m.goal,
    obstacles: m.script.obstacles,
    awaiting: null,
    trajectory: m.days,
    verdict: ruleOn(m.days),
    secondDraft: m.script.secondDraft,
    decisions: m.choices,
  };
}

/**
 * The tally under the input.
 *
 * Placeholder, and deliberately not a database read: Agent W owns the counts,
 * and a landing page that throws because DATABASE_URL is unset loses the entire
 * demo over a decorative line. Swap for `count(rehearsals)` and
 * `count(… where current_day >= 30)` behind a Suspense boundary.
 */
export const FIXTURE_TALLY = { runs: 0, reachedDay30: 0 };
