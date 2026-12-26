"use client";

/**
 * The seam between transport and visuals.
 *
 * Everything the stage draws comes out of `usePulse`. The body of this hook is
 * a poll today; replacing it with an Inngest realtime subscription on
 * `rehearsalChannel` means rewriting this file and touching nothing in
 * stage.tsx, decide.tsx or verdict.tsx — they only ever see a `Pulse`. The
 * polling exists because a venue's wifi drops websockets and the database row
 * is the record either way.
 */

import { useEffect, useRef, useState } from "react";
import { DAY_BEAT_MS } from "@/lib/motion";
import { normalizePulse, type Pulse } from "@/lib/fixture";

/** Slightly slower than a day beat, so each poll brings one or two new days. */
const POLL_MS = 800;

export interface PulseFeed {
  pulse: Pulse | null;
  /** True only before the very first successful read. Not set by later failures. */
  loading: boolean;
  /** Set when the route is unreachable. The screen says so quietly and keeps trying. */
  offline: boolean;
}

/**
 * Poll `/api/pulse/[id]` until the verdict lands.
 *
 * Pass `fixture` to serve a hardcoded pulse and skip the network entirely —
 * that is how every state is reachable before the route exists, and how the
 * demo survives a wedged workflow.
 */
export function usePulse(id: string, fixture?: Pulse | null): PulseFeed {
  const [pulse, setPulse] = useState<Pulse | null>(fixture ?? null);
  const [loading, setLoading] = useState(!fixture);
  const [offline, setOffline] = useState(false);

  // The verdict is read from a ref as well as state so the scheduling loop can
  // see it without being re-created on every poll.
  const settled = useRef(false);

  useEffect(() => {
    if (fixture) return; // Nothing to poll; the fixture is the whole truth.

    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const tick = async () => {
      try {
        const res = await fetch(`/api/pulse/${id}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const next = normalizePulse(await res.json());
        if (cancelled) return;
        setPulse(next);
        setLoading(false);
        setOffline(false);
        // The arrival of a verdict is what stops the poll — not a day counter,
        // because a run that broke on day 17 never reaches day 30.
        if (next.verdict) settled.current = true;
      } catch {
        if (cancelled) return;
        // Keep the last good pulse on screen. A dropped poll mid-demo should
        // look like stillness, not like an error state.
        setOffline(true);
      }
      if (!cancelled && !settled.current) timer = setTimeout(tick, POLL_MS);
    };

    void tick();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, fixture]);

  return { pulse, loading, offline };
}

/**
 * The day the screen is currently showing, which lags the day the run has
 * reached and walks toward it one beat at a time.
 *
 * Without this the timeline snaps forward one or two cells per poll, which
 * reads as a stuttering progress bar. With it, days arrive on their own
 * cadence and the poll is invisible. The local count never runs ahead of the
 * server — it is a lag, not a prediction.
 */
export function useShownDay(target: number): number {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (shown === target) return;
    // Every change goes through the timer, including the catch-up jump: one
    // deferred setState per effect run, rather than a synchronous one that
    // cascades a second render before the browser has painted the first.
    const t = setTimeout(() => setShown(nextShownDay(shown, target)), DAY_BEAT_MS);
    return () => clearTimeout(t);
  }, [shown, target]);

  return shown;
}

/**
 * One step of the ratchet. Pure, and exported, because the whole screen freezes
 * if this is wrong and a frozen screen is the one failure nobody can debug on
 * stage — see use-pulse.test.ts.
 */
export function nextShownDay(shown: number, target: number): number {
  // A new run, or a fixture swap, can move the target backwards.
  if (shown > target) return target;
  // Arriving mid-run, or returning to a backgrounded tab, means catching up on
  // a dozen days. Crawling them at 700ms each reads as a broken screen, so
  // close most of the gap in one step and beat out the last two.
  if (target - shown > 4) return target - 2;
  return shown + 1;
}
