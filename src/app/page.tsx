/**
 * The front door.
 *
 * A server component whose only server work is the counter, so the argument
 * itself is static HTML that paints before any JavaScript arrives. The animated
 * surface is one client component below it, and the live tally is handed down
 * as a prop so the page keeps its Suspense boundary on the server side of the
 * line.
 */

import { Suspense } from "react";
import { Landing } from "@/components/landing";
import { tally } from "@/db/queries";
import { RUN_DAYS } from "@/lib/types";

/**
 * The real counter, read at request time.
 *
 * Decorative, and therefore never allowed to take the page down: a Neon hiccup
 * during the demo costs this line and nothing else. `cacheComponents` also
 * requires an uncached read to sit inside a boundary.
 */
async function Tally() {
  const { runs, reachedDay30 } = await tally().catch(() => ({
    runs: 0,
    reachedDay30: 0,
  }));

  return (
    <>
      {runs.toLocaleString()} {runs === 1 ? "rehearsal" : "rehearsals"}
      <span aria-hidden className="mx-2 text-[var(--line)]">
        ·
      </span>
      {reachedDay30.toLocaleString()} reached day {RUN_DAYS}
    </>
  );
}

export default function Home() {
  return (
    <Landing
      tally={
        /* A dash, not a spinner: the counter arriving quietly is the point. */
        <Suspense fallback={<span aria-hidden>&mdash;</span>}>
          <Tally />
        </Suspense>
      }
    />
  );
}
