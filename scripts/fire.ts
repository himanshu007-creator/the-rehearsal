/**
 * Start a rehearsal without a browser.
 *
 * The real entry point is the `startRehearsal` server action, which also sets a
 * cookie and redirects. This does the two parts that matter to the workflow --
 * open the row, send the event -- so the run can be exercised end to end before
 * the UI exists, and so a bad day at a hackathon has a way to test the backend
 * that does not depend on anything rendering.
 *
 *   npx tsx scripts/fire.ts "I want to stop checking Slack in bed"
 */
import { createRehearsal } from "@/db/queries";
import { inngest } from "@/inngest/client";
import { rehearsalRequested } from "@/inngest/events";
import { seedFrom } from "@/lib/resolve";

// Wrapped rather than top-level await: tsx transpiles this to CJS, which has no
// top-level await. Not worth adding a module config to a four-line script.
async function main() {
  const goal = (process.argv[2] ?? "I want to stop checking Slack in bed").trim();
  const rehearsalId = crypto.randomUUID();
  const personId = `script-${crypto.randomUUID().slice(0, 8)}`;
  const seed = seedFrom(goal);

  await createRehearsal({ id: rehearsalId, personId, goal, seed });
  await inngest.send(rehearsalRequested.create({ rehearsalId, personId, goal, seed }));

  console.log(JSON.stringify({ rehearsalId, personId, goal, seed }, null, 2));
  console.log(`\npulse: curl -s localhost:3000/api/pulse/${rehearsalId} | jq`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
