"use client";

/**
 * Day thirty, or the day it ended.
 *
 * Ordered by what a person actually wants, not by what was expensive to build:
 * the result, then their rewritten sentence, then the curve, then the three
 * decisions that bent it, and only then the coefficients. The model's workings
 * are honest and they are last, because a stranger reading this on their phone
 * needs the sentence more than they need BASE_DECAY.
 */

import Link from "next/link";
import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { LottieMark } from "@/components/lottie-mark";
import { dur, stagger, EASE } from "@/lib/motion";
import { MODEL_NOTES, deltaFor } from "@/lib/resolve";
import {
  RUN_DAYS,
  type Choice,
  type Day,
  type Obstacle,
  type Tactic,
  type Verdict as V,
} from "@/lib/types";

/** The curve's box. Taller than it was, because a flat line needs room to read. */
const W = 320;
const H = 150;
const PAD_X = 10;
const TOP = 18;
const BOT = H - 26;

/**
 * The tactic names are the model's vocabulary, not a person's. Nobody taps
 * "re-anchor"; they move the thing behind something that still happens.
 */
const TACTIC_SAID: Record<Tactic, string> = {
  avoidance: "You skipped it",
  floor: "You did the smallest version",
  "re-anchor": "You moved it behind a cue that still happened",
  "fresh-start": "You waited to restart properly",
  renegotiate: "You made the goal smaller, for good",
};

/** Same for the archetypes: what happened, in the words it happened in. */
const ARCHETYPE_SAID: Record<string, string> = {
  collision: "something more important landed on it",
  "context-break": "your routine changed underneath you",
  "first-miss": "the morning after you first missed",
};

export function Verdict({
  goal,
  secondDraft,
  verdict,
  trajectory,
  obstacles = [],
  decisions = [],
}: {
  goal: string;
  secondDraft: string | null;
  verdict: V;
  trajectory: Day[];
  obstacles?: Obstacle[];
  decisions?: Choice[];
}) {
  const scope = useRef<HTMLElement>(null);
  const path = useRef<SVGPathElement>(null);

  const span = W - PAD_X * 2;
  const points = trajectory.map((d) => ({
    x: PAD_X + ((d.day - 1) / (RUN_DAYS - 1)) * span,
    // Fixed 0-100 scale rather than fitting to this run's range, so two people
    // holding their phones side by side are looking at comparable shapes.
    y: TOP + (1 - Math.max(0, Math.min(100, d.resolve)) / 100) * (BOT - TOP),
    day: d.day,
  }));
  const d = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const last = points[points.length - 1];
  const stroke = verdict.survived ? "var(--held)" : "var(--broke)";

  // Pair each decision with the obstacle it answered, so the screen can say
  // what the question was as well as what they picked. A decision with no
  // matching obstacle is dropped rather than rendered half-blank.
  const answered = decisions
    .map((c) => {
      const o = obstacles.find((x) => x.day === c.day);
      const label = o?.options.find((x) => x.key === c.key)?.label ?? null;
      return o ? { choice: c, obstacle: o, label } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.choice.day - b.choice.day);

  useGSAP(
    () => {
      const tl = gsap.timeline();

      tl.from("[data-head]", {
        y: 12,
        opacity: 0,
        duration: dur(0.9),
        ease: EASE,
        stagger: stagger(0.08),
      });

      const line = path.current;
      if (line) {
        // stroke-dashoffset, not DrawSVGPlugin -- that one is paid and not
        // installed. One dash the length of the path, offset to hide it, then
        // offset to zero: the same effect in two properties.
        const len = line.getTotalLength();
        tl.fromTo(
          line,
          { strokeDasharray: len, strokeDashoffset: len },
          { strokeDashoffset: 0, duration: dur(1.2), ease: EASE },
          "-=0.3",
        );
      }

      tl.from(
        "[data-after]",
        {
          y: 12,
          opacity: 0,
          duration: dur(0.9),
          ease: EASE,
          stagger: stagger(0.08),
        },
        "-=0.5",
      );
    },
    { scope },
  );

  return (
    <main
      ref={scope}
      className="mx-auto w-full max-w-xl flex-1 px-6 py-12 sm:px-8 sm:py-16"
    >
      {/* ---- the mark, first, because it is the only wordless thing here ---- */}
      <div data-head className="flex justify-center">
        <LottieMark mark={verdict.survived ? "held" : "lost"} size={132} />
      </div>

      <p
        data-head
        className="mt-6 text-center font-sans text-xs uppercase tracking-[0.18em] text-[var(--muted)]"
      >
        {verdict.survived ? "Held" : "Broke"}
      </p>

      <h1
        data-head
        className="mt-3 text-center font-serif text-3xl leading-tight text-[var(--on-surface)] sm:text-4xl"
      >
        {verdict.survived
          ? `You reached day ${RUN_DAYS}.`
          : `You broke on day ${verdict.brokeOnDay}.`}
      </h1>

      <p
        data-head
        className="mx-auto mt-4 max-w-sm text-center font-sans text-sm leading-relaxed text-[var(--muted)]"
      >
        {verdict.survived
          ? "Thinner than you started, which is what holding actually looks like."
          : "Which is the useful part. It is cheaper to find out here than in week three."}
      </p>

      {/* ---- the sentence, rewritten. The reason anyone is on this screen. ---- */}
      {secondDraft && (
        <section
          data-head
          className="mt-12 rounded-sm border border-[var(--line)] bg-[var(--raise)] p-6 sm:p-7"
        >
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--broke)]">
            Try this instead
          </p>
          <p className="mt-4 font-serif text-xl leading-relaxed text-[var(--on-surface)] sm:text-2xl">
            {secondDraft}
          </p>
          <p className="mt-5 border-t border-[var(--line)] pt-4 font-sans text-xs leading-relaxed text-[var(--muted)]">
            You wrote &ldquo;{goal}&rdquo;. The rewrite names a cue that already
            happens in your day, which is the difference the evidence actually
            turns on.
          </p>
        </section>
      )}

      {/* ---- the curve ---- */}
      <figure data-after className="mt-12">
        <figcaption className="font-sans text-sm text-[var(--on-surface)]">
          How much of it you had left
        </figcaption>
        <p className="mt-1 font-sans text-xs leading-relaxed text-[var(--muted)]">
          100 on day one by definition. Every day takes a little; the three
          decisions move it more than the days do.
        </p>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mt-4 h-40 w-full sm:h-48"
          role="img"
          aria-label={`Resolve fell from 100 on day 1 to ${Math.round(
            verdict.finalResolve,
          )} on day ${last?.day ?? 0}.${
            verdict.brokeOnDay ? ` It reached zero on day ${verdict.brokeOnDay}.` : ""
          }`}
        >
          {/* Both ends of the scale, named. An unlabelled axis is a decoration. */}
          <line
            x1={PAD_X}
            y1={TOP}
            x2={W - PAD_X}
            y2={TOP}
            stroke="var(--line)"
            strokeWidth={1}
            strokeDasharray="2 4"
          />
          <text x={PAD_X} y={TOP - 6} className="fill-[var(--muted)] text-[9px]">
            100 — all of it
          </text>
          <line
            x1={PAD_X}
            y1={BOT}
            x2={W - PAD_X}
            y2={BOT}
            stroke="var(--line)"
            strokeWidth={1}
          />
          <text x={PAD_X} y={BOT + 13} className="fill-[var(--muted)] text-[9px]">
            0 — done with it
          </text>
          <text
            x={W - PAD_X}
            y={BOT + 13}
            textAnchor="end"
            className="fill-[var(--muted)] text-[9px]"
          >
            Day {RUN_DAYS}
          </text>

          {/* The day it ended, called out where it happened. */}
          {verdict.brokeOnDay && (
            <line
              x1={PAD_X + ((verdict.brokeOnDay - 1) / (RUN_DAYS - 1)) * span}
              y1={TOP}
              x2={PAD_X + ((verdict.brokeOnDay - 1) / (RUN_DAYS - 1)) * span}
              y2={BOT}
              stroke="var(--broke)"
              strokeWidth={1}
              strokeDasharray="2 3"
              opacity={0.5}
            />
          )}

          {points.length > 1 && (
            <path
              ref={path}
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* The three stops, each wearing its own day number. */}
          {answered.map(({ choice }) => {
            const p = points.find((q) => q.day === choice.day);
            if (!p) return null;
            return (
              <g key={choice.day}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={4}
                  fill="var(--surface)"
                  stroke={stroke}
                  strokeWidth={1.5}
                />
                <text
                  x={p.x}
                  y={p.y - 10}
                  textAnchor="middle"
                  className="fill-[var(--muted)] text-[9px] tabular-nums"
                >
                  {choice.day}
                </text>
              </g>
            );
          })}

          {last && <circle cx={last.x} cy={last.y} r={4} fill={stroke} />}
        </svg>

        <p className="mt-2 font-sans text-xs text-[var(--muted)]">
          Ringed points are the three times it stopped and asked you.
        </p>
      </figure>

      {/* ---- what they actually decided ---- */}
      {answered.length > 0 && (
        <section data-after className="mt-12">
          <h2 className="font-sans text-sm text-[var(--on-surface)]">
            The three times it stopped
          </h2>

          <ol className="mt-5 flex flex-col gap-7">
            {answered.map(({ choice, obstacle, label }) => {
              const delta = deltaFor(choice.tactic);
              const gained = delta > 0.5;
              const lost = delta < -0.5;
              return (
                <li
                  key={choice.day}
                  className="border-l-2 pl-4"
                  style={{
                    borderColor: gained
                      ? "var(--held)"
                      : lost
                        ? "var(--broke)"
                        : "var(--line)",
                  }}
                >
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-sans text-sm tabular-nums text-[var(--on-surface)]">
                      Day {choice.day}
                    </span>
                    <span className="font-sans text-xs text-[var(--muted)]">
                      {ARCHETYPE_SAID[choice.archetype] ?? choice.archetype}
                    </span>
                  </div>

                  <p className="mt-2 font-serif text-sm leading-relaxed text-[var(--muted)]">
                    {obstacle.prose}
                  </p>

                  <p className="mt-3 font-sans text-sm leading-relaxed text-[var(--on-surface)]">
                    {choice.timedOut
                      ? "You left it unanswered, which scores the same as skipping."
                      : TACTIC_SAID[choice.tactic]}
                    {label && !choice.timedOut && (
                      <span className="text-[var(--muted)]"> — {label}</span>
                    )}
                  </p>

                  <p
                    className="mt-2 font-sans text-xs tabular-nums"
                    style={{
                      color: gained
                        ? "var(--held)"
                        : lost
                          ? "var(--broke)"
                          : "var(--muted)",
                    }}
                  >
                    {gained
                      ? `Bought back ${delta.toFixed(1)}`
                      : lost
                        ? `Cost you ${Math.abs(delta).toFixed(1)}`
                        : "Broke about even"}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/*
       * Every coefficient behind that curve, on the screen that uses them.
       *
       * A native <details> rather than a modal or a tooltip: no JavaScript, it
       * is keyboard-reachable and screen-reader-announced for free, and it
       * collapses so the honesty does not interrupt the result. Closed, and now
       * last -- it is the most technical thing here and the least urgent.
       */}
      <details data-after className="group mt-12 border-t border-[var(--line)] pt-6">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center font-sans text-sm text-[var(--muted)] underline underline-offset-4 transition-colors duration-500 [transition-timing-function:var(--ease-calm)] hover:text-[var(--on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--broke)]">
          Where these numbers came from — {MODEL_NOTES.length} of them
        </summary>
        <p className="mt-4 font-sans text-sm leading-relaxed text-[var(--muted)]">
          Resolve is an index, not a measurement. Two figures here come from
          published work; the rest are calibrated guesses, and each one says
          which it is. Once resolve reaches zero it stays there, so the line
          never recovers after the day it ended.
        </p>
        <dl className="mt-5 flex flex-col gap-4 border-l border-[var(--line)] pl-4">
          {MODEL_NOTES.map((n) => (
            <div key={n.label}>
              <dt className="flex flex-wrap items-baseline gap-x-3 font-sans text-sm text-[var(--on-surface)]">
                {n.label}
                <span className="tabular-nums text-[var(--broke)]">
                  {n.value}
                </span>
              </dt>
              <dd className="mt-1 font-sans text-xs leading-relaxed text-[var(--muted)]">
                {n.note}
              </dd>
            </div>
          ))}
        </dl>
      </details>

      <div data-after className="mt-10">
        <Link
          href="/app"
          className="inline-flex min-h-11 items-center font-sans text-sm text-[var(--muted)] underline underline-offset-4 transition-colors duration-500 [transition-timing-function:var(--ease-calm)] hover:text-[var(--on-surface)]"
        >
          Rehearse another one
        </Link>
      </div>
    </main>
  );
}
