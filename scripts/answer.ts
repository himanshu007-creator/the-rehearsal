/**
 * Answer an open park from the command line.
 *
 *   npx tsx scripts/answer.ts <rehearsalId> <a|b|c>
 *
 *
 * Set REHEARSAL_BASE_URL to answer a run on a deployed instance.
 *
 * Reads the open obstacle from the pulse route so the tactic sent always matches
 * the option actually offered, rather than being guessed here.
 */
import { inngest } from "@/inngest/client";
import { decisionMade } from "@/inngest/events";
import type { Archetype, Tactic } from "@/lib/types";

async function main() {
  const [id, key = "c"] = process.argv.slice(2);
  if (!id) throw new Error("usage: tsx scripts/answer.ts <rehearsalId> <a|b|c>");

  const base = process.env.REHEARSAL_BASE_URL ?? "http://localhost:3000";
  const res = await fetch(`${base}/api/pulse/${id}`);
  const pulse = (await res.json()) as {
    awaiting: {
      day: number;
      archetype: Archetype;
      options: { key: string; tactic: Tactic }[];
    } | null;
  };
  if (!pulse.awaiting) throw new Error("nothing is parked right now");

  const option = pulse.awaiting.options.find((o) => o.key === key);
  if (!option) throw new Error(`no option "${key}" on this obstacle`);

  await inngest.send(
    decisionMade.create({
      rehearsalId: id,
      day: pulse.awaiting.day,
      archetype: pulse.awaiting.archetype,
      key: option.key,
      tactic: option.tactic,
    }),
  );
  console.log(`answered day ${pulse.awaiting.day} (${pulse.awaiting.archetype}) with "${key}" -> ${option.tactic}`);
}

main().catch((err) => {
  console.error(err.message ?? err);
  process.exit(1);
});
