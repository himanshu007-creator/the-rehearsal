"use client";

/**
 * The stage: thirty days, a draining bar, and three stops.
 *
 * Two clocks run here and they are not the same clock. `pulse.currentDay` is
 * where the durable run has actually got to, arriving in lumps every ~800ms.
 * `shownDay` is what the screen is currently admitting to, walking toward it one
 * `DAY_BEAT_MS` at a time. Animating the second against the first is what keeps
 * the poll invisible — without it the ribbon jerks forward two cells per fetch
 * and the whole thing reads as a loading bar rather than a month passing.
 */

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { usePulse, useShownDay } from "@/components/use-pulse";
import { Ribbon } from "@/components/ribbon";
import { dur, stagger, EASE } from "@/lib/motion";
import { RUN_DAYS, type Day, type Obstacle } from "@/lib/types";
import type { Pulse } from "@/lib/fixture";
import { Decide } from "./decide";
import { Verdict } from "./verdict";


export function Stage({
  rehearsalId,
  fixture,
}: {
  rehearsalId: string;
  fixture: Pulse | null;
}) {
  const { pulse, loading, offline } = usePulse(rehearsalId, fixture);
  const shownDay = useShownDay(pulse?.currentDay ?? 0);

  const today: Day | undefined = pulse?.trajectory[shownDay - 1];
  const resolve = today?.resolve ?? pulse?.trajectory[0]?.resolve ?? 100;

  // Hold the verdict back until the ribbon has caught up with the run. A page
  // opened after the run finished still gets the last beat or two of the month
  // before being told how it ended, which is the difference between a result
  // and a reveal.
  const ruled =
    pulse?.verdict && shownDay >= pulse.currentDay ? pulse.verdict : null;

  if (ruled && pulse) {
    return (
      <Verdict
        goal={pulse.goal}
        secondDraft={pulse.secondDraft}
        verdict={ruled}
        trajectory={pulse.trajectory}
        obstacles={pulse.obstacles}
        decisions={pulse.decisions}
      />
    );
  }

  // The run is parked when the pulse says so *and* the screen has arrived at
  // the day being asked about — otherwise the sheet slides up over a ribbon
  // that is still filling in, and the question arrives before its own context.
  const parked = pulse?.status === "parked" && shownDay >= pulse.currentDay;

  /**
   * The route already decided which park is open and hands it over as
   * `awaiting`. The fallback is the most recent park at or before today —
   * deliberately not an exact day match, because once the run resumes
   * `awaiting` goes null and an exact match would unmount the sheet on the very
   * poll that closes it, so it would vanish instead of sliding away. Holding the
   * last obstacle keeps it mounted with `open={false}` long enough to leave.
   */
  const obstacle: Obstacle | undefined =
    pulse?.awaiting ??
    pulse?.obstacles.filter((o) => o.day <= pulse.currentDay).at(-1);

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-6 py-12 sm:px-8 sm:py-20">
      {/* The sentence stays on screen the whole month. It is the thing all of
          this is about, so it is set in serif and never shrinks to a chip. */}
      <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
        Rehearsing
      </p>
      <p className="mt-3 font-serif text-lg leading-relaxed text-[var(--on-surface)] sm:text-xl">
        {pulse?.goal || (loading ? "…" : "your thirty days")}
      </p>

      <div className="mt-12">
        <DayCount shownDay={shownDay} parked={parked} />
        <Texture text={today?.texture} loading={loading} />
      </div>

      <Ribbon shownDay={shownDay} trajectory={pulse?.trajectory ?? []} />

      <ResolveBar resolve={resolve} delta={today?.delta ?? 0} />

      {/* Honest, and quiet about it. The last good pulse stays on screen. */}
      {offline && (
        <p className="mt-8 font-sans text-xs text-[var(--muted)]">
          Lost the thread for a second. Still listening.
        </p>
      )}

      {/* Mounted for the whole park so it can play its own exit; `open` is what
          drives it, not mount/unmount, which cannot be animated out. */}
      {obstacle && (
        <Decide
          key={obstacle.day}
          obstacle={obstacle}
          open={!!parked}
          rehearsalId={rehearsalId}
          live={!fixture}
        />
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ *
 * The day counter
 * ------------------------------------------------------------------ */

function DayCount({ shownDay, parked }: { shownDay: number; parked: boolean }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="font-sans text-5xl tabular-nums leading-none text-[var(--on-surface)] sm:text-6xl">
        {String(Math.max(shownDay, 1)).padStart(2, "0")}
      </span>
      <span className="font-sans text-sm text-[var(--muted)]">
        of {RUN_DAYS}
      </span>
      {/* No count-up on the day number. A number that tweens is a scoreboard;
          this one just becomes the next number, like a date does. */}
      {parked && (
        <span className="ml-auto font-sans text-xs uppercase tracking-[0.14em] text-[var(--broke)]">
          Stopped
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * The day's one line
 * ------------------------------------------------------------------ */

/**
 * The scribe writes textures as `Day 12. Friday. …` so they read correctly
 * anywhere. On this screen the day number is already set in 48px type two lines
 * up, so the prefix is dropped and the weekday kept — removing a duplicate, not
 * adding a numbering of our own.
 */
const stripDayPrefix = (t: string) => t.replace(/^Day\s+\d+\.\s*/, "");

function Texture({ text, loading }: { text?: string; loading: boolean }) {
  const node = useRef<HTMLParagraphElement>(null);

  // Cross-fade on every change. Not aria-live: a new sentence every 700ms would
  // make a screen reader unusable, and the day count plus the decision dialog
  // carry everything that actually matters.
  useGSAP(
    () => {
      gsap.fromTo(
        node.current,
        { opacity: 0, y: 6 },
        { opacity: 1, y: 0, duration: dur(0.6), ease: EASE },
      );
    },
    { dependencies: [text] },
  );

  return (
    <p
      ref={node}
      className="mt-4 min-h-12 font-sans text-sm leading-relaxed text-[var(--muted)] sm:text-base"
    >
      {text ? stripDayPrefix(text) : loading ? "" : "Waiting for the first day."}
    </p>
  );
}

/* ------------------------------------------------------------------ *
 * The resolve bar
 * ------------------------------------------------------------------ */

/**
 * Drains. Never flashes.
 *
 * The width and the colour are CSS transitions rather than GSAP tweens: there is
 * nothing to orchestrate here, one property each, and the reduced-motion floor
 * in globals.css already collapses them for free. GSAP is reserved for the
 * things that genuinely need a timeline — the ribbon's stagger and the sheet.
 *
 * The colour slides continuously from sage to clay across the lower half of the
 * range via `color-mix`, so a failing run gets gradually warmer instead of
 * snapping to red at a threshold.
 */
function ResolveBar({ resolve, delta }: { resolve: number; delta: number }) {
  const pct = Math.max(0, Math.min(100, resolve));
  const held = Math.max(0, Math.min(1, pct / 55));

  return (
    <div className="mt-12">
      <div className="flex items-baseline justify-between">
        <span className="font-sans text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          Resolve
        </span>
        <span className="flex items-baseline gap-2">
          <span className="font-sans text-2xl tabular-nums text-[var(--on-surface)]">
            {Math.round(pct)}
          </span>
          <Delta value={delta} />
        </span>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--line)]">
        <div
          className="h-full rounded-full transition-[width,background-color] duration-[900ms] [transition-timing-function:var(--ease-calm)]"
          style={{
            width: `${pct}%`,
            background: `color-mix(in oklab, var(--held) ${held * 100}%, var(--broke))`,
          }}
        />
      </div>
    </div>
  );
}

/**
 * The day's delta, counted up rather than printed.
 *
 * This is the one number worth tweening: it is the only place a choice's effect
 * is visible as a quantity, and watching +9 arrive digit by digit is what makes
 * a good answer feel like it bought something. Still slow, still eased.
 */
function Delta({ value }: { value: number }) {
  const node = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = node.current;
      if (!el) return;
      const counter = { n: 0 };
      gsap.to(counter, {
        n: value,
        duration: dur(0.8),
        ease: EASE,
        onUpdate: () => {
          const n = counter.n;
          el.textContent = `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}`;
        },
      });
    },
    { dependencies: [value] },
  );

  return (
    <span
      ref={node}
      className="w-12 font-sans text-sm tabular-nums text-[var(--muted)]"
    />
  );
}
