import { rehearsal } from "@/inngest/functions/rehearsal";

/**
 * Everything the serve route registers. One function: the rehearsal itself.
 *
 * The scribe is a plain async function called from inside a step rather than a
 * second Inngest function, because it has nothing to coordinate — it is one HTTP
 * call with a 6s ceiling and a guaranteed fallback, and making it durable would
 * buy a retry we explicitly do not want.
 */
export const functions = [rehearsal];
