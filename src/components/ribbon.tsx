"use client";

/**
 * The thirty-day ribbon.
 *
 * Lifted out of the stage so the landing page can run the same component on a
 * loop instead of owning a second, drifting copy of the app's signature visual.
 * Nothing in here knows about a rehearsal: it takes a day count and a
 * trajectory and inks cells, which is all either caller needs.
 */

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { dur, stagger, EASE } from "@/lib/motion";
import { PARK_DAYS, RUN_DAYS, type Day } from "@/lib/types";

const PARK_DAY_LIST = Object.values(PARK_DAYS);
const DAYS = Array.from({ length: RUN_DAYS }, (_, i) => i + 1);


/**
 * Thirty cells, soaking in left to right.
 *
 * Each cell's ink is a separate element whose transform GSAP owns outright —
 * React never writes a `style` prop on it, so the inline values GSAP sets are
 * not clobbered by a re-render. `soaked` remembers which days have already
 * played so a re-render doesn't replay the month.
 *
 * Marked `aria-hidden`: it is a picture of what the day count and the resolve
 * number already say in words.
 */
export function Ribbon({
  shownDay,
  trajectory,
}: {
  shownDay: number;
  trajectory: Day[];
}) {
  const scope = useRef<HTMLDivElement>(null);
  const soaked = useRef(new Set<number>());
  const primed = useRef(false);

  useGSAP(
    () => {
      // Hide every cell before first paint. useGSAP runs in a layout effect, so
      // this lands before the browser draws and there is no flash of a full month.
      if (!primed.current) {
        gsap.set("[data-ink]", { scaleY: 0, opacity: 0 });
        primed.current = true;
      }

      const fresh = DAYS.filter((d) => d <= shownDay && !soaked.current.has(d));
      if (!fresh.length) return;
      fresh.forEach((d) => soaked.current.add(d));

      // Ink soaking into paper: it grows from the baseline and darkens, rather
      // than sliding in from the side. A long duration with the staggered
      // arrival is what makes a catch-up of six days read as a wash rather
      // than six separate events.
      gsap.to(
        fresh.map((d) => `[data-ink="${d}"]`),
        {
          scaleY: 1,
          opacity: 1,
          duration: dur(0.9),
          ease: EASE,
          stagger: stagger(0.07),
        },
      );
    },
    { dependencies: [shownDay], scope },
  );

  return (
    <div ref={scope} aria-hidden className="mt-10">
      {/* The lane above carries the three stops, visible from day one. Knowing
          they are coming is the point: this is a rehearsal, not an ambush. */}
      <div className="grid grid-cols-30 gap-[2px]">
        {DAYS.map((d) => (
          <div key={d} className="flex h-2 items-start justify-center">
            {PARK_DAY_LIST.includes(d) && (
              <span className="block size-[3px] rounded-full bg-[var(--broke)]" />
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-30 gap-[2px]">
        {DAYS.map((d) => {
          const isPark = PARK_DAY_LIST.includes(d);
          const broke = (trajectory[d - 1]?.resolve ?? 1) <= 0;
          return (
            <div
              key={d}
              className={`relative h-10 overflow-hidden rounded-[1px] sm:h-14 ${
                // Unreached days are the paper itself, barely ruled. Park days
                // are ruled in clay so the three stops are legible before
                // they arrive.
                isPark
                  ? "border-t border-[var(--broke)]/60 bg-[var(--line)]/40"
                  : "bg-[var(--line)]/40"
              }`}
            >
              <span
                data-ink={d}
                className={`absolute inset-0 origin-bottom ${
                  broke
                    ? "bg-[var(--broke)]"
                    : isPark
                      ? "bg-[var(--broke)]/70"
                      : "bg-[var(--on-surface)]/80"
                }`}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
