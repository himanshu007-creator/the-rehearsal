/**
 * The server shell.
 *
 * Deliberately thin: it resolves the id, decides whether this is a real run or
 * a fixture, and hands off. It does not touch the database — the stage polls
 * `/api/pulse/[id]` for everything including the goal sentence, so there is
 * exactly one source of truth on this screen instead of a server snapshot and a
 * client stream disagreeing about what day it is.
 *
 * `?state=running|parked|survived|broke` renders a hardcoded month with no
 * network at all. That is how every state gets eyeballed, and the fallback if
 * the workflow is wedged at demo time.
 *
 * The `<Suspense>` is not decoration. Cache Components is on, so reading
 * `params` or `searchParams` outside a boundary makes the whole route
 * unprerenderable — the build fails rather than shipping a slow page. Wrapping
 * the dynamic half means the frame below paints from the static shell
 * immediately and the stage streams into it, which on venue wifi is the
 * difference between a blank screen and an apparently instant one.
 */

import { Suspense } from "react";
import { fixturePulse, isFixtureState } from "@/lib/fixture";
import { Stage } from "./stage";

type Props = {
  // Next 16: both are Promises.
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function RehearsalPage(props: Props) {
  return (
    <Suspense fallback={<Waiting />}>
      <Resolved {...props} />
    </Suspense>
  );
}

async function Resolved({ params, searchParams }: Props) {
  const { id } = await params;
  const { state } = await searchParams;

  return (
    <Stage
      rehearsalId={id}
      fixture={isFixtureState(state) ? fixturePulse(state) : null}
    />
  );
}

/**
 * The static shell. Same frame, same type, in the same place as the stage's
 * first line, so the handover is a word changing rather than a layout moving.
 * No spinner — nothing here is worth a spinner.
 */
function Waiting() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-6 py-12 sm:px-8 sm:py-20">
      <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
        Rehearsing
      </p>
      <p className="mt-3 font-serif text-lg leading-relaxed text-[var(--muted)] sm:text-xl">
        Finding your run.
      </p>
    </main>
  );
}
