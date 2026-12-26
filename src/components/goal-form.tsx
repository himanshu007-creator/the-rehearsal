"use client";

/**
 * The input. One sentence, three optional chip rows, one optional line.
 *
 * The chips are buttons backed by hidden inputs rather than radio groups,
 * because every row is optional *and* un-pickable again: a radio can be set but
 * not unset without a reset control, and someone who taps "In a hostel" by
 * accident should be able to tap it off. That is the only reason this component
 * holds state at all — everything else is native form behaviour, including the
 * length limits, which match the event schema in src/inngest/events.ts so the
 * server action never has to reject anything the browser could have caught.
 */

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { startRehearsal } from "@/app/actions";
import { dur, stagger, EASE } from "@/lib/motion";
import type { Chips } from "@/lib/types";

/**
 * Human labels for the raw keys. The keys go to the model; these go to people.
 * Order inside a row is the order `Chips` declares, so nothing reads as ranked.
 */
const ROWS: {
  name: keyof Chips;
  legend: string;
  options: { value: string; label: string }[];
}[] = [
  {
    name: "who",
    legend: "Right now I'm",
    options: [
      { value: "student", label: "Studying" },
      { value: "working", label: "Working" },
      { value: "both", label: "Both" },
    ],
  },
  {
    name: "home",
    legend: "I sleep",
    options: [
      { value: "family", label: "With family" },
      { value: "alone", label: "On my own" },
      { value: "hostel", label: "In a hostel" },
      { value: "pg", label: "In a PG" },
    ],
  },
  {
    name: "eats",
    legend: "What eats the day",
    options: [
      { value: "commute", label: "A commute" },
      { value: "shifts", label: "Shift work" },
      { value: "placements", label: "Placement season" },
      { value: "caregiving", label: "Caring for someone" },
      { value: "nothing", label: "Nothing in particular" },
    ],
  },
];

export function GoalForm() {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const scope = useRef<HTMLFormElement>(null);

  // The form arrives rather than appears. Long and staggered: this is the first
  // thing anyone sees of the app and it sets the register for the next minute.
  useGSAP(
    () => {
      gsap.from("[data-arrive]", {
        y: 14,
        opacity: 0,
        duration: dur(0.9),
        ease: EASE,
        stagger: stagger(0.08),
      });
    },
    { scope },
  );

  const toggle = (name: string, value: string) =>
    setPicked((p) => ({ ...p, [name]: p[name] === value ? "" : value }));

  return (
    <form ref={scope} action={startRehearsal} className="flex flex-col gap-10">
      <div data-arrive>
        <label
          htmlFor="goal"
          className="block font-sans text-sm tracking-wide text-[var(--muted)]"
        >
          The one thing you want to change
        </label>
        <textarea
          id="goal"
          name="goal"
          required
          minLength={3}
          maxLength={200}
          rows={2}
          placeholder="I want to stop checking Slack in bed."
          // `field-sizing-content` grows the box with the sentence natively —
          // no resize observer, no scroll-height dance.
          className="mt-3 w-full resize-none border-0 border-b border-[var(--line)] bg-transparent pb-3 font-serif text-2xl leading-snug text-[var(--on-surface)] outline-none transition-colors duration-500 [transition-timing-function:var(--ease-calm)] placeholder:text-[var(--muted)]/50 focus:border-[var(--broke)] field-sizing-content sm:text-3xl"
        />
      </div>

      {ROWS.map((row) => (
        <fieldset key={row.name} data-arrive className="border-0 p-0">
          <legend className="mb-3 font-sans text-sm tracking-wide text-[var(--muted)]">
            {row.legend}{" "}
            <span className="text-[var(--muted)]/60">— optional</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {row.options.map((o) => {
              const on = picked[row.name] === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(row.name, o.value)}
                  // 44px floor on the tap target, and no hover-only state:
                  // the selected chip is legible by fill alone on a phone.
                  className={`min-h-11 rounded-full border px-4 font-sans text-sm transition-colors duration-500 [transition-timing-function:var(--ease-calm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--broke)] ${
                    on
                      ? "border-[var(--on-surface)] bg-[var(--on-surface)] text-[var(--surface)]"
                      : "border-[var(--line)] text-[var(--muted)] hover:border-[var(--muted)]"
                  }`}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
          {/* What actually travels. Empty string when nothing is picked, which
              the action reads as absent. */}
          <input type="hidden" name={row.name} value={picked[row.name] ?? ""} />
        </fieldset>
      ))}

      <div data-arrive>
        <label
          htmlFor="extraContext"
          className="block font-sans text-sm tracking-wide text-[var(--muted)]"
        >
          Anything else that matters?{" "}
          <span className="text-[var(--muted)]/60">— optional</span>
        </label>
        <input
          id="extraContext"
          name="extraContext"
          type="text"
          maxLength={140}
          placeholder="My brother shares the room."
          className="mt-3 min-h-11 w-full border-0 border-b border-[var(--line)] bg-transparent pb-2 font-sans text-base text-[var(--on-surface)] outline-none transition-colors duration-500 [transition-timing-function:var(--ease-calm)] placeholder:text-[var(--muted)]/50 focus:border-[var(--broke)]"
        />
      </div>

      <div data-arrive>
        <Submit />
      </div>
    </form>
  );
}

/**
 * Split out only because `useFormStatus` reads the status of the form above it
 * — it returns nothing useful when called from the component that owns the form.
 */
function Submit() {
  const { pending } = useFormStatus();
  return (
    <>
      <button
        type="submit"
        disabled={pending}
        className="min-h-14 w-full rounded-full bg-[var(--on-surface)] px-6 font-sans text-base text-[var(--surface)] transition-opacity duration-500 [transition-timing-function:var(--ease-calm)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--broke)] disabled:opacity-45 sm:w-auto sm:min-w-64"
      >
        {pending ? "Writing your month…" : "Rehearse thirty days"}
      </button>
      {/* The pending state is a sentence, not a spinner. Roughly five seconds
          pass here while the scribe writes; a spinner would make them feel long. */}
      <p
        aria-live="polite"
        className="mt-3 min-h-5 font-sans text-sm text-[var(--muted)]"
      >
        {pending ? "Three obstacles, chosen for what you just told us." : ""}
      </p>
    </>
  );
}
