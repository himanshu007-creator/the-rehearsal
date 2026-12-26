import { eventType } from "inngest";
import { z } from "zod";
import { ARCHETYPES, TACTICS } from "@/lib/types";

/**
 * Event vocabulary.
 *
 * Zod schemas are Standard Schema compliant, so Inngest validates these at
 * runtime as well as compile time. No `.default()` or `.transform()`: `eventType`
 * rejects schemas whose input and output types differ.
 */

export const chipsSchema = z.object({
  who: z.enum(["student", "working", "both"]).optional(),
  home: z.enum(["family", "alone", "hostel", "pg"]).optional(),
  eats: z
    .enum(["commute", "shifts", "placements", "caregiving", "nothing"])
    .optional(),
});

/** The trigger. One sentence, and whatever context the person volunteered. */
export const rehearsalRequested = eventType("rehearsal/requested", {
  schema: z.object({
    rehearsalId: z.string(),
    /** The `person` cookie. Not auth — just enough to say "your rehearsals". */
    personId: z.string(),
    goal: z.string().min(3).max(200),
    chips: chipsSchema.optional(),
    extraContext: z.string().max(140).optional(),
    /**
     * Derived from the goal text by the caller, carried on the event so the run
     * and any replay of it perturb identically. Determinism is the whole point.
     */
    seed: z.number().int(),
  }),
});

/** Resumes a parked run. Fired by the person, from their own phone. */
export const decisionMade = eventType("rehearsal/decision", {
  schema: z.object({
    rehearsalId: z.string(),
    day: z.number().int(),
    archetype: z.enum(ARCHETYPES),
    key: z.string(),
    tactic: z.enum(TACTICS),
  }),
});

/** A closed tab should not hold a concurrency seat for five minutes. */
export const rehearsalAbandoned = eventType("rehearsal/abandoned", {
  schema: z.object({ rehearsalId: z.string() }),
});
