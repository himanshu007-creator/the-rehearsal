"use client";

/**
 * The case for rehearsing, told once, on the way to `/app`.
 *
 * Everything here is argument, so the motion's only job is pacing: each section
 * arrives as you reach it rather than all at once, which is the difference
 * between reading a page and being shown one. The hero plays on load; the rest
 * is ScrollTrigger. Under `prefers-reduced-motion` every tween collapses to
 * zero duration via `dur()`, the hero ribbon stops looping and renders complete,
 * and the page is simply there, fully formed -- the reveal is never the only
 * thing making content visible.
 */

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { LottieMark } from "@/components/lottie-mark";
import { Ribbon } from "@/components/ribbon";
import { ARCHETYPE_ICON } from "@/components/icons";
import { dur, stagger, EASE, prefersReduced } from "@/lib/motion";
import { PARK_DAYS, RUN_DAYS } from "@/lib/types";

gsap.registerPlugin(ScrollTrigger);

/** Lally's median, and the only number on this page that isn't ours. */
const AUTOMATIC_DAY = 66;

/** The hero month, played fast. Slower than this and nobody waits for day 30. */
const DEMO_BEAT_MS = 150;
/** How long the finished month holds before the ribbon starts over. */
const DEMO_REST_MS = 2600;

/**
 * The headline, pre-split. Two lines of words rather than one string, so the
 * break is deliberate at every width and each word can be staggered -- GSAP's
 * SplitText does this properly but it is a paid plugin and not installed.
 */
const HEADLINE = [
  ["You", "fail", "in", "simulation"],
  ["so", "you", "don\u2019t", "fail", "in", "January."],
];

/** The three ways a resolution actually dies, in the order they arrive. */
const ARCHETYPES = [
  {
    key: "collision",
    day: PARK_DAYS.collision,
    name: "The collision",
    body: "Something legitimately more important lands on the slot you promised. Not laziness — a real conflict, and the first one always wins.",
  },
  {
    key: "context-break",
    day: PARK_DAYS["context-break"],
    name: "The context break",
    body: "You travel, or guests arrive, or the routine moves. Habits are bound to their surroundings, so a changed room breaks the chain before your willpower gets a vote.",
  },
  {
    key: "first-miss",
    day: PARK_DAYS["first-miss"],
    name: "The morning after",
    body: "You already missed once, yesterday. One miss measurably costs you nothing. Two in a row is where it ends — and the instinct to restart cleanly on Monday is the trap, not the fix.",
  },
] as const;

const STEPS = [
  "Write one sentence about what you want to change, and a little about your life if you want it to hurt.",
  "Thirty days run in about thirty-five seconds, each with a line of your own month in it.",
  "Three times it stops dead and waits for you. What you choose bends the rest of the run.",
];

/** Lally's rise toward automaticity: fast at first, then a long, flat tail. */
const AUTO_SPAN = 84;
function automaticity(day: number) {
  return 1 - Math.exp(-day / 22);
}

/**
 * Walk a month, rest at the end, start again.
 *
 * The ribbon remembers which days it has already inked, so a loop cannot be
 * done by winding `shownDay` back to zero -- it is remounted instead, which is
 * what the returned `cycle` is for as a React key. Under reduced motion this
 * returns a finished, static month and never schedules anything.
 */
function useDemoMonth() {
  const [state, setState] = useState({ day: 1, cycle: 0 });

  useEffect(() => {
    if (prefersReduced()) {
      setState({ day: RUN_DAYS, cycle: 0 });
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const step = (day: number, cycle: number) => {
      setState({ day, cycle });
      const done = day >= RUN_DAYS;
      timer = setTimeout(
        () => step(done ? 1 : day + 1, done ? cycle + 1 : cycle),
        done ? DEMO_REST_MS : DEMO_BEAT_MS,
      );
    };
    step(1, 0);
    return () => clearTimeout(timer);
  }, []);

  return state;
}

export function Landing({ tally }: { tally: ReactNode }) {
  const scope = useRef<HTMLDivElement>(null);
  const curve = useRef<SVGPathElement>(null);
  const demo = useDemoMonth();

  // The curve is static geometry; only its drawing is animated.
  const W = 320;
  const H = 128;
  const PAD = 12;
  const TOP = 16;
  const BOT = H - 24;
  const xOf = (d: number) => PAD + (d / AUTO_SPAN) * (W - PAD * 2);
  const yOf = (d: number) => BOT - automaticity(d) * (BOT - TOP);
  const path = Array.from({ length: AUTO_SPAN + 1 }, (_, d) =>
    `${d === 0 ? "M" : "L"}${xOf(d).toFixed(1)},${yOf(d).toFixed(1)}`,
  ).join(" ");

  useGSAP(
    () => {
      gsap
        .timeline()
        .from("[data-eyebrow]", { y: 10, opacity: 0, duration: dur(0.7), ease: EASE })
        // Word by word, which is the one place on the page worth the extra
        // detail: it is the only sentence everybody reads.
        .from(
          "[data-word]",
          {
            y: 18,
            opacity: 0,
            duration: dur(0.8),
            ease: EASE,
            stagger: stagger(0.045),
          },
          "-=0.35",
        )
        .from(
          "[data-hero]",
          {
            y: 14,
            opacity: 0,
            duration: dur(0.9),
            ease: EASE,
            stagger: stagger(0.09),
          },
          "-=0.45",
        );

      // One trigger per section rather than a batch: each block should arrive
      // on its own terms, and a batch would fire the lot on a short phone.
      gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
        gsap.from(el, {
          y: 16,
          opacity: 0,
          duration: dur(0.9),
          ease: EASE,
          scrollTrigger: { trigger: el, start: "top 88%", once: true },
        });
      });

      const line = curve.current;
      if (line && !prefersReduced()) {
        // Scrubbed rather than fired once: the curve draws under the reader's
        // own scroll, so the flat tail takes as long to get through as it
        // deserves to.
        const len = line.getTotalLength();
        gsap.fromTo(
          line,
          { strokeDasharray: len, strokeDashoffset: len },
          {
            strokeDashoffset: 0,
            ease: "none",
            scrollTrigger: {
              trigger: line,
              start: "top 85%",
              end: "top 35%",
              scrub: 0.6,
            },
          },
        );
        gsap.from("[data-curve-mark]", {
          opacity: 0,
          duration: dur(0.6),
          ease: EASE,
          stagger: stagger(0.15),
          scrollTrigger: { trigger: line, start: "top 55%", once: true },
        });
      }
    },
    { scope },
  );

  return (
    <div ref={scope} className="flex-1">
      {/* ---------------- hero ---------------- */}
      <section className="mx-auto w-full max-w-2xl px-6 pb-20 pt-16 sm:px-8 sm:pb-28 sm:pt-24">
        <p
          data-eyebrow
          className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--muted)]"
        >
          The Rehearsal
        </p>

        <h1 className="mt-5 font-serif text-3xl leading-[1.15] text-[var(--on-surface)] sm:text-5xl">
          {HEADLINE.map((lineWords, i) => (
            <span key={i} className="block">
              {lineWords.map((w, j) => (
                // The gap is a margin, not a text space. A space between two
                // inline-blocks is collapsible and was being swallowed whole;
                // an em margin is the same width and cannot be. No overflow
                // mask either -- it clipped the descenders on "you" and
                // "January", and y+opacity reveals the word perfectly well
                // without one.
                <span
                  key={j}
                  data-word
                  className="inline-block mr-[0.25em] last:mr-0"
                >
                  {w}
                </span>
              ))}
            </span>
          ))}
        </h1>

        <p
          data-hero
          className="mt-6 max-w-prose font-sans text-base leading-relaxed text-[var(--muted)]"
        >
          Type the one thing you want to change next year. The first thirty days
          run in under a minute — and three times they stop and make you decide
          something, because that is how resolutions actually end.
        </p>

        <div data-hero className="mt-10 flex flex-wrap items-center gap-6">
          <Link
            href="/app"
            className="inline-flex min-h-12 items-center rounded-sm bg-[var(--broke)] px-7 font-sans text-sm text-[var(--surface)] transition-opacity duration-500 [transition-timing-function:var(--ease-calm)] hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--broke)]"
          >
            Rehearse one now
          </Link>
          <p className="font-sans text-sm tabular-nums text-[var(--muted)]">
            {tally}
          </p>
        </div>

        {/* The product itself, running. The same component the real stage uses,
            on a loop -- the one ambient thing on the page, which is why the
            breathing Lottie is not here too. */}
        <div data-hero className="mt-14">
          <Ribbon key={demo.cycle} shownDay={demo.day} trajectory={[]} />
          <p className="mt-4 font-sans text-xs text-[var(--muted)]">
            Thirty days. The three marks above the ribbon are where it stops and
            asks you something.
          </p>
        </div>
      </section>

      {/* ---------------- how it goes ---------------- */}
      <section className="border-t border-[var(--line)]">
        <div className="mx-auto w-full max-w-2xl px-6 py-16 sm:px-8 sm:py-20">
          <h2
            data-reveal
            className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--muted)]"
          >
            What happens
          </h2>
          <ol className="mt-8 flex flex-col gap-8">
            {STEPS.map((s, i) => (
              <li key={s} data-reveal className="flex gap-5">
                <span
                  aria-hidden
                  className="mt-1 font-sans text-sm tabular-nums text-[var(--broke)]"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="max-w-prose font-sans text-base leading-relaxed text-[var(--on-surface)]">
                  {s}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------- the three deaths ---------------- */}
      <section className="border-t border-[var(--line)]">
        <div className="mx-auto w-full max-w-2xl px-6 py-16 sm:px-8 sm:py-20">
          <h2
            data-reveal
            className="font-serif text-2xl leading-snug text-[var(--on-surface)] sm:text-3xl"
          >
            Resolutions don&rsquo;t die of laziness.
          </h2>
          <p
            data-reveal
            className="mt-4 max-w-prose font-sans text-base leading-relaxed text-[var(--muted)]"
          >
            They die of three specific things, and each one arrives as a
            decision rather than a failure. The run stops on all three.
          </p>

          <div className="mt-10 flex flex-col gap-9">
            {ARCHETYPES.map((a) => {
              const Icon = ARCHETYPE_ICON[a.key];
              return (
                <article
                  key={a.name}
                  data-reveal
                  className="flex gap-5 border-l-2 border-[var(--broke)] pl-5"
                >
                  <Icon className="mt-1 size-6 shrink-0 text-[var(--broke)]" />
                  <div>
                    <p className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                      Day {a.day}
                    </p>
                    <h3 className="mt-2 font-serif text-xl text-[var(--on-surface)]">
                      {a.name}
                    </h3>
                    <p className="mt-2 max-w-prose font-sans text-sm leading-relaxed text-[var(--muted)]">
                      {a.body}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---------------- how it ends ---------------- */}
      <section className="border-t border-[var(--line)]">
        <div className="mx-auto w-full max-w-2xl px-6 py-16 sm:px-8 sm:py-20">
          <h2
            data-reveal
            className="font-serif text-2xl leading-snug text-[var(--on-surface)] sm:text-3xl"
          >
            It ends one of two ways.
          </h2>

          <div className="mt-10 grid gap-10 sm:grid-cols-2">
            {[
              {
                mark: "held" as const,
                title: "The loop closes",
                body: "You reach day thirty with something left. Thinner than you started, which is what holding actually looks like.",
              },
              {
                mark: "lost" as const,
                title: "It lets go",
                body: "Resolve hits zero on a day you can name. That is the useful outcome — it is far cheaper to learn it here than in week three.",
              },
            ].map((end) => (
              <article key={end.mark} data-reveal className="text-center">
                {/* Held back until scrolled to, or it finishes unwatched. */}
                <div className="flex justify-center">
                  <LottieMark mark={end.mark} size={128} playOnView />
                </div>
                <h3 className="mt-4 font-serif text-xl text-[var(--on-surface)]">
                  {end.title}
                </h3>
                <p className="mx-auto mt-2 max-w-xs font-sans text-sm leading-relaxed text-[var(--muted)]">
                  {end.body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- why thirty days is short ---------------- */}
      <section className="border-t border-[var(--line)]">
        <div className="mx-auto w-full max-w-2xl px-6 py-16 sm:px-8 sm:py-20">
          <h2
            data-reveal
            className="font-serif text-2xl leading-snug text-[var(--on-surface)] sm:text-3xl"
          >
            Thirty days was never going to be enough.
          </h2>
          <p
            data-reveal
            className="mt-4 max-w-prose font-sans text-base leading-relaxed text-[var(--muted)]"
          >
            A behaviour takes a median of {AUTOMATIC_DAY} days to become
            automatic, and the spread runs from 18 to 254 (Lally et al., 2010).
            A thirty-day resolution stops here, well short of the flat part:
          </p>

          <figure data-reveal className="mt-8">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="h-36 w-full sm:h-44"
              role="img"
              aria-label={`Automaticity rises steeply and then flattens. Day ${RUN_DAYS}, where this app stops, is well below the plateau; the median of ${AUTOMATIC_DAY} days sits further along.`}
            >
              <line
                x1={PAD}
                y1={TOP}
                x2={W - PAD}
                y2={TOP}
                stroke="var(--line)"
                strokeWidth={1}
                strokeDasharray="2 4"
              />
              <text x={PAD} y={TOP - 5} className="fill-[var(--muted)] text-[9px]">
                automatic
              </text>

              <line
                x1={PAD}
                y1={BOT}
                x2={W - PAD}
                y2={BOT}
                stroke="var(--line)"
                strokeWidth={1}
              />

              {/* Where this app stops, and where the evidence says it gets easy. */}
              {[
                { d: RUN_DAYS, label: `day ${RUN_DAYS}`, color: "var(--broke)" },
                { d: AUTOMATIC_DAY, label: `day ${AUTOMATIC_DAY}`, color: "var(--held)" },
              ].map(({ d, label, color }) => (
                <g key={d} data-curve-mark>
                  <line
                    x1={xOf(d)}
                    y1={TOP}
                    x2={xOf(d)}
                    y2={BOT}
                    stroke={color}
                    strokeWidth={1}
                    strokeDasharray="2 3"
                    opacity={0.6}
                  />
                  <circle cx={xOf(d)} cy={yOf(d)} r={3.5} fill={color} />
                  <text
                    x={xOf(d)}
                    y={BOT + 14}
                    textAnchor="middle"
                    className="text-[9px] tabular-nums"
                    fill={color}
                  >
                    {label}
                  </text>
                </g>
              ))}

              <path
                ref={curve}
                d={path}
                fill="none"
                stroke="var(--on-surface)"
                strokeWidth={2}
                strokeLinecap="round"
                opacity={0.75}
              />
            </svg>
            <figcaption className="mt-3 font-sans text-xs leading-relaxed text-[var(--muted)]">
              The shape is Lally&rsquo;s; the exact curve is drawn for
              illustration, not fitted to her data.
            </figcaption>
          </figure>

          <p
            data-reveal
            className="mt-8 max-w-prose font-sans text-base leading-relaxed text-[var(--muted)]"
          >
            Which is why this is a rehearsal and not a tracker. Imagining the
            obstacles beats imagining the success, and a plan shaped{" "}
            <em className="not-italic text-[var(--on-surface)]">
              after X, I will Y
            </em>{" "}
            carries a medium-to-large effect across 94 studies (Gollwitzer &amp;
            Sheeran, 2006). You leave with one of those sentences, written under
            pressure, about your own week.
          </p>
        </div>
      </section>

      {/* ---------------- close ---------------- */}
      <section className="border-t border-[var(--line)]">
        <div className="mx-auto w-full max-w-2xl px-6 py-16 text-center sm:px-8 sm:py-24">
          <p
            data-reveal
            className="mx-auto max-w-md font-serif text-2xl leading-snug text-[var(--on-surface)] sm:text-3xl"
          >
            One sentence. Thirty days. Three decisions you&rsquo;d rather not
            make in February.
          </p>
          <div data-reveal className="mt-10">
            <Link
              href="/app"
              className="inline-flex min-h-12 items-center rounded-sm bg-[var(--broke)] px-7 font-sans text-sm text-[var(--surface)] transition-opacity duration-500 [transition-timing-function:var(--ease-calm)] hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--broke)]"
            >
              Start a rehearsal
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
