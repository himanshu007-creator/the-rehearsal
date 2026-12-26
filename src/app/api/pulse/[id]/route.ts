import { getDecisions, getRehearsal } from "@/db/queries";
import { trajectory } from "@/lib/resolve";
import { RUN_DAYS, type Choice, type Day, type Obstacle } from "@/lib/types";

/**
 * One rehearsal, as plain JSON.
 *
 * Two readers, same shape. The stage polls this every ~2s so a venue's wifi
 * killing the websocket degrades to a slightly jerkier animation instead of a
 * frozen screen — the realtime pings are cosmetic and this is the record. And an
 * agent driving the product reads this rather than scraping the page: it tells
 * you whether a park is open, what it says, and which keys you may answer with.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  // Next 16: dynamic params arrive as a promise.
  const { id } = await params;

  const row = await getRehearsal(id);
  if (!row) {
    return Response.json({ error: "no such rehearsal" }, { status: 404 });
  }

  const rows = await getDecisions(id);
  const choices: Choice[] = rows.map((d) => ({
    day: d.day,
    archetype: d.archetype,
    key: d.choiceKey,
    tactic: d.tactic,
    timedOut: d.timedOut,
  }));

  const obstacles: Obstacle[] = row.script?.obstacles ?? [];

  /**
   * Days so far.
   *
   * Once ruled, the stored trajectory is the authority. Before that there is no
   * stored curve — the run only writes one at the end — so we recompute it.
   * That is free and safe precisely because `trajectory` is pure and
   * deterministic in (goal, seed, choices): recomputing here yields the same
   * numbers the run published over the websocket, not a second opinion. Sliced
   * to `currentDay` so the JSON never shows a day the animation has not reached.
   */
  const full: Day[] =
    row.trajectory ??
    (row.script
      ? trajectory({ goal: row.goal, seed: row.seed, textures: row.script.textures, choices })
      : []);
  const days = full.slice(0, Math.max(row.currentDay, 0));

  /** The park that is open right now, if one is. The only thing an agent can act on. */
  const awaiting =
    row.status === "parked"
      ? (obstacles.find((o) => o.day === row.currentDay) ?? null)
      : null;

  return Response.json(
    {
      id: row.id,
      status: row.status,
      goal: row.goal,
      scriptSource: row.scriptSource,
      currentDay: row.currentDay,
      of: RUN_DAYS,
      obstacles,
      awaiting,
      days,
      decisions: choices,
      verdict:
        row.status === "ruled"
          ? {
              survived: row.survived,
              brokeOnDay: row.brokeOnDay,
              finalResolve: row.finalResolve,
              secondDraft: row.secondDraft,
              curve: full.map((d) => d.resolve),
            }
          : null,
    },
    // A poller that gets a cached answer is a frozen screen with extra steps.
    { headers: { "cache-control": "no-store" } },
  );
}
