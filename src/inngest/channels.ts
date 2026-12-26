import { channel } from "inngest/realtime";
import { z } from "zod";
import { ARCHETYPES, TACTICS } from "@/lib/types";

/**
 * The live feed the screen animates against.
 *
 * Day pings are published non-durably with `inngest.realtime.publish()` rather
 * than `step.realtime.publish()`. They are cosmetic: a ping lost to a retry costs
 * a frame of animation, not correctness, and a durable publish would spend a step
 * execution on each of thirty cartoon frames. The DB is the record; this is the
 * animation. `/api/pulse/[id]` reads the record when this drops.
 */

const optionSchema = z.object({
  key: z.string(),
  label: z.string(),
  tactic: z.enum(TACTICS),
});

export const rehearsalChannel = channel({
  name: (rehearsalId: string) => `rehearsal:${rehearsalId}`,
  topics: {
    /** One per simulated day. */
    day: {
      schema: z.object({
        day: z.number(),
        of: z.number(),
        resolve: z.number(),
        delta: z.number(),
        texture: z.string(),
      }),
    },
    /** The run has stopped and is waiting on this person. */
    park: {
      schema: z.object({
        day: z.number(),
        archetype: z.enum(ARCHETYPES),
        prose: z.string(),
        options: z.array(optionSchema),
      }),
    },
    /** They answered — or the five minutes ran out, which is also an answer. */
    resumed: {
      schema: z.object({
        day: z.number(),
        tactic: z.enum(TACTICS),
        delta: z.number(),
        note: z.string(),
        timedOut: z.boolean(),
      }),
    },
    /** Day 30. */
    verdict: {
      schema: z.object({
        survived: z.boolean(),
        brokeOnDay: z.number().nullable(),
        finalResolve: z.number(),
        secondDraft: z.string(),
        /** The whole curve, so the verdict screen can draw it in one go. */
        curve: z.array(z.number()),
      }),
    },
  },
});

/** Counters the whole room can see while thirty people play at once. */
export const tallyChannel = channel({
  name: "tally",
  topics: {
    tally: {
      schema: z.object({
        runs: z.number(),
        reachedDay30: z.number(),
      }),
    },
  },
});
