import { serve } from "inngest/next";
import { inngest } from "@/inngest/client";
import { functions } from "@/inngest/functions";

/**
 * A rehearsal is one long-running request by design: thirty 700ms day beats plus
 * three genuine parks. 300s is Vercel's ceiling for a fluid function, and the
 * client's `checkpointing.maxRuntime` (240s) sits under it so a run checkpoints
 * with Inngest before Vercel pulls the plug rather than after.
 */
export const maxDuration = 300;

export const { GET, POST, PUT } = serve({ client: inngest, functions });
