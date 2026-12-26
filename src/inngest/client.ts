import { Inngest } from "inngest";

/**
 * checkpointing.maxRuntime sits under the 300s maxDuration declared on the serve
 * route, so a run checkpoints with Inngest before Vercel's ceiling arrives rather
 * than after it. A rehearsal can sit parked for five minutes waiting on a person.
 */
export const inngest = new Inngest({
  id: "the-rehearsal",
  checkpointing: { maxRuntime: "240s" },
});
