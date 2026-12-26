import { asc, eq, sql } from "drizzle-orm";
import { db, decisions, rehearsals } from "@/db";
import { RUN_DAYS, type Archetype, type Chips, type Day, type Script, type Tactic } from "@/lib/types";

/**
 * Every DB round trip the workflow and the pulse route make, in one file.
 *
 * Deliberately dumb: no caching, no transactions, no retries. Neon over HTTP is
 * one round trip per call, and the orchestrator decides which of these are
 * durable (inside a `step.run`, so they happen exactly once) and which are
 * cosmetic (called from the function body, wrapped in `.catch()`, so a dropped
 * write costs a frame of animation rather than a run). That distinction lives at
 * the call site, not here — these are just queries.
 */

/**
 * Written by the server action, not the workflow, so the stage page always finds
 * a row to render even if Inngest has not picked the event up yet. An empty
 * stage with a spinner is a worse first second than an empty stage with the
 * person's own sentence on it.
 */
export async function createRehearsal(row: {
  id: string;
  personId: string;
  goal: string;
  seed: number;
  chips?: Chips;
  extraContext?: string;
}) {
  await db.insert(rehearsals).values({
    id: row.id,
    personId: row.personId,
    goal: row.goal,
    seed: row.seed,
    chips: row.chips,
    extraContext: row.extraContext,
  });
}

export async function getRehearsal(id: string) {
  const [row] = await db.select().from(rehearsals).where(eq(rehearsals.id, id)).limit(1);
  return row;
}

/** In park order, which is also day order. */
export async function getDecisions(id: string) {
  return db
    .select()
    .from(decisions)
    .where(eq(decisions.rehearsalId, id))
    .orderBy(asc(decisions.day));
}

/** Written once, before day 1 ticks, so the pulse route can serve obstacles immediately. */
export async function saveScript(
  id: string,
  script: Script,
  source: "groq" | "fallback",
  runId: string,
) {
  await db
    .update(rehearsals)
    .set({ script, scriptSource: source, runId })
    .where(eq(rehearsals.id, id));
}

/**
 * The animation's only durable trace.
 *
 * Two readers depend on this column: `/api/pulse/[id]` serves it when the
 * websocket drops, and the orchestrator reads it back on every replay of its own
 * body to work out which days it has already animated. See the comment in
 * `rehearsal.ts` — that second use is the subtle one.
 */
export async function markDay(id: string, day: number) {
  await db.update(rehearsals).set({ currentDay: day }).where(eq(rehearsals.id, id));
}

/** `parked` while a run waits on a person, `running` once it has its answer. */
export async function setStatus(id: string, status: "running" | "parked" | "ruled") {
  await db.update(rehearsals).set({ status }).where(eq(rehearsals.id, id));
}

/** One row per park, timeouts included — a run that nobody answered has three. */
export async function recordDecision(row: {
  rehearsalId: string;
  day: number;
  archetype: Archetype;
  choiceKey: string;
  tactic: Tactic;
  delta: number;
  timedOut: boolean;
}) {
  await db.insert(decisions).values(row);
}

/** Day 30. Everything the verdict screen reads, written in one statement. */
export async function ruleRehearsal(
  id: string,
  v: {
    trajectory: Day[];
    survived: boolean;
    brokeOnDay: number | null;
    finalResolve: number;
    secondDraft: string;
  },
) {
  await db
    .update(rehearsals)
    .set({
      trajectory: v.trajectory,
      survived: v.survived,
      brokeOnDay: v.brokeOnDay,
      finalResolve: v.finalResolve,
      secondDraft: v.secondDraft,
      status: "ruled",
      currentDay: RUN_DAYS,
    })
    .where(eq(rehearsals.id, id));
}

/**
 * The counters the whole room sees. Two aggregates, one scan — a room counter is
 * not worth a second round trip.
 */
export async function tally(): Promise<{ runs: number; reachedDay30: number }> {
  const [row] = await db
    .select({
      runs: sql<number>`count(*)::int`,
      reachedDay30: sql<number>`(count(*) filter (where ${rehearsals.currentDay} >= ${RUN_DAYS}))::int`,
    })
    .from(rehearsals);
  return row ?? { runs: 0, reachedDay30: 0 };
}
