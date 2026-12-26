"use client";

/**
 * The decision sheet.
 *
 * Built on a native `<dialog>` opened with `showModal()`, which is doing real
 * work here and not just semantics: it gives the focus trap, the inert
 * background, the top-layer stacking and the accessible dialog role for free.
 * A hand-rolled sheet would be thirty lines of keydown handling to arrive at
 * the same place, worse.
 *
 * It cannot be dismissed. `onCancel` is prevented because there is no "later" —
 * the run is genuinely stopped and waiting on this person, and the three
 * options are the only exits. One of them is effectively "let it slide", so
 * nobody is actually trapped; they just have to say so.
 *
 * The options are not good and bad, so they are not coloured as right and
 * wrong. Identical treatment, identical weight, in the order the script wrote
 * them.
 */

import { useRef, useState, useTransition } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { answerDecision } from "@/app/actions";
import { LottieMark } from "@/components/lottie-mark";
import { dur, stagger, EASE } from "@/lib/motion";
import type { Obstacle, Option } from "@/lib/types";

export function Decide({
  obstacle,
  open,
  rehearsalId,
  live,
}: {
  obstacle: Obstacle;
  /** Driven by the pulse. Mount is permanent for the park so the exit can play. */
  open: boolean;
  rehearsalId: string;
  /** False in fixture mode: show the acknowledged state, call nothing. */
  live: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const prose = useRef<HTMLParagraphElement>(null);
  const [chosen, setChosen] = useState<Option | null>(null);
  const [failed, setFailed] = useState(false);
  const [, startAnswering] = useTransition();

  useGSAP(
    () => {
      const el = dialog.current;
      if (!el) return;

      if (open) {
        if (!el.open) el.showModal();
        // Focus the prose, not the first option: a keyboard or screen-reader
        // user should meet the obstacle before the answers to it.
        prose.current?.focus();
        gsap
          .timeline()
          .fromTo(
            panel.current,
            { yPercent: 100 },
            { yPercent: 0, duration: dur(0.7), ease: EASE },
          )
          .from(
            "[data-option]",
            {
              y: 10,
              opacity: 0,
              duration: dur(0.6),
              ease: EASE,
              stagger: stagger(0.07),
            },
            "-=0.35",
          );
        return;
      }

      // The run has resumed. Leave the way it arrived, then hand the top layer
      // back — `close()` has to wait for the tween or the sheet vanishes mid-slide.
      if (el.open) {
        gsap.to(panel.current, {
          yPercent: 100,
          duration: dur(0.6),
          ease: EASE,
          onComplete: () => el.close(),
        });
      }
    },
    // Scoped to the panel so `[data-option]` can only ever match this sheet's
    // own buttons, not a second sheet mid-handover between two parks.
    { dependencies: [open], scope: panel },
  );

  const answer = (option: Option) => {
    setChosen(option); // Optimistic: the acknowledgement is instant, the write is not.
    setFailed(false);
    if (!live) return;
    startAnswering(async () => {
      try {
        await answerDecision({
          rehearsalId,
          day: obstacle.day,
          archetype: obstacle.archetype,
          key: option.key,
          tactic: option.tactic,
        });
      } catch {
        setFailed(true);
      }
    });
  };

  return (
    <dialog
      ref={dialog}
      // The run does not go anywhere. Escape is not an answer.
      onCancel={(e) => e.preventDefault()}
      aria-labelledby="decide-day"
      className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none bg-transparent p-0 backdrop:bg-[var(--on-surface)]/25"
    >
      <div
        ref={panel}
        className="mx-auto max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border-t border-[var(--line)] bg-[var(--surface)] px-6 pb-10 pt-6 shadow-[0_-12px_40px_-24px_var(--on-surface)] sm:px-8"
      >
        <div className="flex items-start gap-4">
          {/*
           * The only thing breathing on the screen while the run is parked.
           * Small, because it is a pulse and not a mascot — and it is here
           * rather than behind the sheet so that on a 390px phone, where the
           * sheet is most of the viewport, it is actually visible.
           */}
          <LottieMark mark="splash" size={72} className="-my-2 shrink-0" />
          <div className="min-w-0">
            <p
              id="decide-day"
              className="font-sans text-xs uppercase tracking-[0.18em] text-[var(--broke)]"
            >
              Day {obstacle.day} · stopped
            </p>
            <p className="mt-1 font-sans text-sm text-[var(--muted)]">
              This run is waiting for you. Not for a timer — for you,
              specifically.
            </p>
          </div>
        </div>

        {/* Serif, second person, and focusable so it is the first thing read. */}
        <p
          ref={prose}
          tabIndex={-1}
          className="mt-7 font-serif text-xl leading-relaxed text-[var(--on-surface)] outline-none sm:text-2xl"
        >
          {obstacle.prose}
        </p>

        {chosen ? (
          <Acknowledged option={chosen} failed={failed} onRetry={() => answer(chosen)} />
        ) : (
          <ul className="mt-8 flex flex-col gap-3">
            {obstacle.options.map((o) => (
              <li key={o.key} data-option>
                <button
                  type="button"
                  onClick={() => answer(o)}
                  // Every option looks the same on purpose. 56px tall, full
                  // width, in thumb reach at the bottom of the sheet.
                  className="min-h-14 w-full rounded-2xl border border-[var(--line)] px-5 py-4 text-left font-sans text-base leading-snug text-[var(--on-surface)] transition-colors duration-500 [transition-timing-function:var(--ease-calm)] hover:border-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--broke)] active:bg-[var(--line)]/50"
                >
                  {o.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}

/**
 * What a choice looks like once it is made.
 *
 * No verdict on it, no "good call", no score. It repeats what they said and
 * tells them the month is moving again, because that is all that is true yet —
 * what the choice cost or bought shows up in the resolve bar behind the sheet.
 */
function Acknowledged({
  option,
  failed,
  onRetry,
}: {
  option: Option;
  failed: boolean;
  onRetry: () => void;
}) {
  const node = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.from(node.current, {
      opacity: 0,
      y: 8,
      duration: dur(0.7),
      ease: EASE,
    });
  });

  return (
    <div ref={node} className="mt-8" aria-live="polite">
      <p className="rounded-2xl border border-[var(--line)] bg-[var(--line)]/30 px-5 py-4 font-sans text-base leading-snug text-[var(--on-surface)]">
        {option.label}
      </p>
      {failed ? (
        <p className="mt-4 font-sans text-sm text-[var(--broke)]">
          That didn&rsquo;t reach the run.{" "}
          <button
            type="button"
            onClick={onRetry}
            className="min-h-11 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--broke)]"
          >
            Send it again
          </button>
        </p>
      ) : (
        <p className="mt-4 font-sans text-sm text-[var(--muted)]">
          Noted. The month is moving again — you don&rsquo;t need to do anything
          else.
        </p>
      )}
    </div>
  );
}
