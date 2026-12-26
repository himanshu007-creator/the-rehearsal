import {
  boolean, index, integer, jsonb, pgTable, real, serial, text, timestamp,
} from "drizzle-orm/pg-core";
import type { Archetype, Chips, Day, Script, Tactic } from "../lib/types";

/** One rehearsal. One goal, thirty days, three decisions. */
export const rehearsals = pgTable(
  "rehearsals",
  {
    id: text("id").primaryKey(),
    /** The `person` cookie. Not auth. */
    personId: text("person_id").notNull(),
    goal: text("goal").notNull(),

    /** What they volunteered about their life. Both optional, both shape the prose. */
    chips: jsonb("chips").$type<Chips>(),
    extraContext: text("extra_context"),

    /**
     * Derived from the goal text, so the same sentence always replays the same
     * month. Persisted rather than recomputed: if the derivation ever changes,
     * old rows still replay as they were shown.
     */
    seed: integer("seed").notNull(),

    /** Everything the scribe wrote, in one jsonb blob. Written once, read whole. */
    script: jsonb("script").$type<Script>(),
    /** "groq" or "fallback" — so the UI can be honest about where the prose came from. */
    scriptSource: text("script_source"),

    /**
     * Advanced as the run walks the month. The realtime pings are cosmetic and
     * lossy by design, so this column is what `/api/pulse/[id]` serves when a
     * venue's wifi drops the websocket mid-demo.
     */
    currentDay: integer("current_day").notNull().default(0),
    status: text("status").notNull().default("running"),

    trajectory: jsonb("trajectory").$type<Day[]>(),
    survived: boolean("survived"),
    brokeOnDay: integer("broke_on_day"),
    finalResolve: real("final_resolve"),
    secondDraft: text("second_draft"),

    runId: text("run_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("rehearsals_person_idx").on(t.personId),
    index("rehearsals_created_idx").on(t.createdAt),
  ],
);

/** What they chose at each park, and what it cost or bought. */
export const decisions = pgTable(
  "decisions",
  {
    id: serial("id").primaryKey(),
    rehearsalId: text("rehearsal_id").notNull(),
    day: integer("day").notNull(),
    archetype: text("archetype").$type<Archetype>().notNull(),
    choiceKey: text("choice_key").notNull(),
    tactic: text("tactic").$type<Tactic>().notNull(),
    delta: real("delta").notNull(),
    /** True when the five minutes ran out and nobody answered. */
    timedOut: boolean("timed_out").notNull().default(false),
    answeredAt: timestamp("answered_at").notNull().defaultNow(),
  },
  (t) => [index("decisions_rehearsal_idx").on(t.rehearsalId)],
);
