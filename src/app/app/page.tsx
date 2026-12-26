/**
 * The app itself: where a rehearsal is started.
 *
 * A server component wrapping one client form, so the prose and the tally are
 * static HTML and only the chips ship JavaScript. Single column at every width:
 * the laptop gets wider margins and a larger goal sentence, not a second layout.
 *
 * The case for doing this at all lives on `/`. Anyone here has already read it
 * or skipped it on purpose, so this page argues nothing and asks one question.
 */

import { Suspense } from "react";
import Link from "next/link";
import { GoalForm } from "@/components/goal-form";
import { tally } from "@/db/queries";
import { RUN_DAYS } from "@/lib/types";

/**
 * The real counter, read at request time.
 *
 * Its own component behind its own Suspense boundary for two reasons. One,
 * `cacheComponents` fails the build on an uncached read that isn't wrapped.
 * Two, and more importantly: this line is decorative, and a decorative line
 * must never be able to take the page down with it. A Neon hiccup during the
 * demo costs the counter and nothing else, because the form above it is static
 * HTML that has already painted.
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

export default function App() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-6 py-16 sm:px-8 sm:py-24">
      <header className="mb-14">
        <Link
          href="/"
          className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--muted)] transition-colors duration-500 [transition-timing-function:var(--ease-calm)] hover:text-[var(--on-surface)]"
        >
          The Rehearsal
        </Link>
        <h1 className="mt-4 font-serif text-xl leading-relaxed text-[var(--on-surface)] sm:text-2xl">
          You fail in simulation so you don&rsquo;t fail in January.
        </h1>
      </header>

      <GoalForm />

      <div className="mt-16 border-t border-[var(--line)] pt-8">
        {/* Quiet by design: a counter that shouts is a leaderboard, and this is
            not a competition. Tabular figures so it doesn't jitter as it grows. */}
        <p className="font-sans text-sm tabular-nums text-[var(--muted)]">
          {/* A dash, not a spinner: the counter arriving quietly is the point. */}
          <Suspense fallback={<span aria-hidden>&mdash;</span>}>
            <Tally />
          </Suspense>
        </p>

        <p className="mt-6 max-w-prose font-sans text-sm leading-relaxed text-[var(--muted)]">
          Thirty days in about thirty-five seconds. Three times it stops and
          waits for you. The coefficients behind the curve are estimates and the
          verdict screen lists every one of them.
        </p>
      </div>
    </main>
  );
}
