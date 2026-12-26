"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { inngest } from "@/inngest/client";
import { chipsSchema, decisionMade, rehearsalRequested } from "@/inngest/events";
import { createRehearsal } from "@/db/queries";
import { seedFrom } from "@/lib/resolve";
import type { Archetype, Chips, Tactic } from "@/lib/types";

/**
 * The two things the browser is allowed to do: start a rehearsal, and answer a
 * park. Everything else it does is read.
 */

/** A year. Long enough that "your rehearsals" means something; it is not auth. */
const PERSON_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Who this is, as far as the concurrency key is concerned.
 *
 * Not a login. Its entire job is to stop one person's second tab from starting a
 * second run while their first is still parked, and to let them see their own
 * history. httpOnly because nothing on the client needs to read it.
 */
async function personId(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get("person")?.value;
  if (existing) return existing;

  const fresh = crypto.randomUUID();
  jar.set("person", fresh, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: PERSON_COOKIE_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });
  return fresh;
}

/** Empty selects come back as "", which is not a chip. */
function readChips(form: FormData): Chips | undefined {
  const raw = {
    who: form.get("who")?.toString() || undefined,
    home: form.get("home")?.toString() || undefined,
    eats: form.get("eats")?.toString() || undefined,
  };
  // Reusing the event's own schema rather than writing a second one: if a chip
  // is ever added it is added in one place.
  const parsed = chipsSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  return Object.values(parsed.data).some(Boolean) ? parsed.data : undefined;
}

/**
 * Start a run and go to its stage.
 *
 * The row is inserted here rather than by the workflow, so the stage page always
 * finds something: the person's own sentence on screen in the first paint beats
 * a spinner waiting for Inngest to pick the event up. The workflow fills in the
 * script, the days and the verdict as it goes.
 */
export async function startRehearsal(formData: FormData): Promise<void> {
  const goal = (formData.get("goal")?.toString() ?? "").trim().replace(/\s+/g, " ");
  const extraContext = (formData.get("extraContext")?.toString() ?? "").trim().slice(0, 140);

  // The event schema caps these too; checking here means a bad sentence never
  // becomes a run that exists only to fail.
  if (goal.length < 3 || goal.length > 200) {
    redirect(`/?e=${goal.length > 200 ? "long" : "short"}`);
  }

  const rehearsalId = crypto.randomUUID();
  const person = await personId();
  const chips = readChips(formData);

  /**
   * Derived here and carried on the event rather than recomputed downstream, so
   * the run and any replay of it perturb identically. Determinism is the product:
   * the same sentence has to replay the same month, or the verdict is a mood.
   */
  const seed = seedFrom(goal);

  await createRehearsal({
    id: rehearsalId,
    personId: person,
    goal,
    seed,
    chips,
    extraContext: extraContext || undefined,
  });

  await inngest.send(
    rehearsalRequested.create({
      rehearsalId,
      personId: person,
      goal,
      seed,
      chips,
      extraContext: extraContext || undefined,
    }),
  );

  // Throws by design — must stay outside any try/catch.
  redirect(`/rehearsal/${rehearsalId}`);
}

/**
 * Answer an open park. Thin on purpose: the run is parked on
 * `step.waitForEvent`, so sending the event *is* the resume. No DB write here —
 * the workflow records the decision inside a durable step, which is the only
 * place that can guarantee it happens exactly once.
 */
export async function answerDecision(input: {
  rehearsalId: string;
  day: number;
  archetype: Archetype;
  key: string;
  tactic: Tactic;
}): Promise<void> {
  await inngest.send(decisionMade.create(input));
}
