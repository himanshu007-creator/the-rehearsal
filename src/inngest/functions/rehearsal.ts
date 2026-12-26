import { NonRetriableError } from "inngest";
import { inngest } from "@/inngest/client";
import { rehearsalChannel, tallyChannel } from "@/inngest/channels";
import { decisionMade, rehearsalAbandoned, rehearsalRequested } from "@/inngest/events";
import { briefTheScribe } from "@/inngest/functions/scribe";
import {
  getRehearsal,
  markDay,
  recordDecision,
  ruleRehearsal,
  saveScript,
  setStatus,
  tally,
} from "@/db/queries";
import { deltaFor, trajectory, verdict } from "@/lib/resolve";
import { DAY_BEAT_MS } from "@/lib/motion";
import {
  ARCHETYPES,
  PARK_DAYS,
  RUN_DAYS,
  type Choice,
  type Day,
  type Tactic,
} from "@/lib/types";

/**
 * The orchestrator: thirty simulated days, three genuine stops.
 *
 * ## What is durable and what is not
 *
 * Durable (a `step.*` call, memoized, happens exactly once, survives a crash):
 * the scribe call, each park's question, each park's wait, each park's decision
 * row, and the ruling. Those are the run.
 *
 * Cosmetic (plain calls in the function body, every failure swallowed): the
 * thirty day pings and the `currentDay` writes. Those are the animation. A
 * dropped realtime frame costs a frame; it must never cost a run, and it must
 * never cost a step execution either — thirty durable publishes would be thirty
 * round trips to spend on cartoon frames.
 *
 * ## The replay problem, and `cursor`
 *
 * Inngest re-executes this function body from the top every time a step
 * resolves. Steps are memoized, so they are cheap on replay — but the day loop
 * is not a step, so a naive loop would re-publish days 1-4 after the first park
 * resumes, days 1-12 after the second, and 1-23 after the third: about 27
 * seconds of the screen animating backwards through days it already showed, in
 * a 35-second demo.
 *
 * So the body asks the database where the animation actually got to, once per
 * pass, and starts after it. `currentDay` is already written for the pulse
 * route's benefit; this is the same column read back. It must be a live read
 * outside any step — a `step.run` would memoize the first answer (0) forever,
 * which is exactly the wrong value.
 */
export const rehearsal = inngest.createFunction(
  {
    id: "rehearsal",
    name: "Rehearse thirty days",
    triggers: [{ event: rehearsalRequested }],
    /**
     * One run per person at a time. Thirty people in a room press at once; each
     * of them gets their own seat and nobody queues behind a stranger.
     */
    /*
     * Three, not one.
     *
     * One per person reads as the tidy answer, but a parked run holds its seat
     * for up to five minutes, and `rehearsalAbandoned` is fired from a browser
     * unload handler -- which mobile Safari drops routinely. So a person whose
     * phone locked mid-run would be silently queued behind a ghost until the
     * timeout, which at a demo looks exactly like a broken app. Three lets them
     * retry twice while still refusing to let one phone start thirty runs.
     */
    concurrency: [{ key: "event.data.personId", limit: 3 }],
    /**
     * A closed tab should not hold that seat for the five minutes a park is
     * willing to wait. (`match` is the shorthand; the explicit form is
     * `if: "async.data.rehearsalId == event.data.rehearsalId"`.)
     */
    cancelOn: [{ event: rehearsalAbandoned, match: "data.rehearsalId" }],
  },
  async ({ event, step, runId }) => {
    const { rehearsalId, goal, seed, chips, extraContext } = event.data;

    /**
     * Some things never become true by waiting, and a retry will not make an
     * empty text box into a goal. NonRetriableError fails the run once, loudly,
     * with something a person can read rather than a stack trace.
     */
    const sentence = goal.trim();
    if (sentence.length < 8 || sentence.split(/\s+/).length < 3 || !/[A-Za-z]{3}/.test(sentence)) {
      throw new NonRetriableError(
        `"${sentence}" is not a goal yet. Write it as a sentence — something you would actually say out loud, like "I want to stop checking Slack in bed".`,
      );
    }

    // ---------------------------------------------------------------------
    // 1. The prose. One model call, every failure already handled inside it.
    // ---------------------------------------------------------------------
    const briefed = await step.run("brief-the-scribe", async () => {
      const { script, source } = await briefTheScribe({ goal: sentence, chips, extraContext });
      // Persisted in the same step as the call, so the row and the run can
      // never disagree about which script this is.
      await saveScript(rehearsalId, script, source, runId);
      return { script, source };
    });

    const script = briefed.script;
    const textures = script.textures;

    // ---------------------------------------------------------------------
    // 2. The walk.
    // ---------------------------------------------------------------------

    /** The choices answered so far. `trajectory` takes partials, so this grows. */
    const choices: Choice[] = [];

    /**
     * First day this pass through the body is allowed to animate. See the header.
     *
     * Failing this read is survivable: it degrades to re-animating days the
     * screen has already seen, which is ugly, rather than killing a run over a
     * query that exists only to make the animation tidy.
     */
    const animatedThrough = await getRehearsal(rehearsalId)
      .then((r) => r?.currentDay ?? 0)
      .catch(() => 0);
    let cursor = animatedThrough + 1;

    /**
     * Publish days `from..to` at one per DAY_BEAT_MS. The pause is deliberately
     * in the function body rather than a `step.sleep` — thirty durable sleeps
     * would be thirty round trips and the run would take minutes instead of
     * seconds. A rehearsal is allowed to be one long-running request.
     */
    const animate = async (days: Day[], from: number, to: number) => {
      for (let day = from; day <= to; day++) {
        const d = days[day - 1];
        if (!d) break;
        await Promise.all([
          inngest.realtime
            .publish(rehearsalChannel(rehearsalId).day, {
              day: d.day,
              of: RUN_DAYS,
              resolve: d.resolve,
              delta: d.delta,
              texture: d.texture,
            })
            // Awaited, but it cannot fail: a frame nobody received is still a
            // frame, and the DB below is the record.
            .catch(() => undefined),
          markDay(rehearsalId, day).catch(() => undefined),
        ]);
        await new Promise((resolve) => setTimeout(resolve, DAY_BEAT_MS));
      }
    };

    for (const archetype of ARCHETYPES) {
      const parkDay = PARK_DAYS[archetype];
      const obstacle = script.obstacles.find((o) => o.archetype === archetype);
      if (!obstacle) {
        // Both the zod schema and the fallback guarantee three obstacles in
        // order, so this is a bug in the script, not a flaky model — retrying
        // would just produce the same broken script.
        throw new NonRetriableError(`script has no "${archetype}" obstacle`);
      }

      // Recomputed from the choices known so far. Deterministic in (goal, seed,
      // choices), so the days before this park are byte-identical to the ones
      // already on screen — the curve never retcons itself.
      await animate(trajectory({ goal: sentence, seed, textures, choices }), cursor, parkDay);
      cursor = Math.max(cursor, parkDay + 1);

      // Asking is durable so the question is published exactly once, however
      // many times this body replays.
      await step.run(`ask-${archetype}`, async () => {
        await Promise.all([
          inngest.realtime
            .publish(rehearsalChannel(rehearsalId).park, {
              day: parkDay,
              archetype,
              prose: obstacle.prose,
              options: obstacle.options.map((o) => ({
                key: o.key,
                label: o.label,
                tactic: o.tactic,
              })),
            })
            .catch(() => undefined),
          setStatus(rehearsalId, "parked").catch(() => undefined),
        ]);
      });

      /**
       * The run genuinely stops here. No polling, no held connection, no
       * in-memory promise: Inngest parks the run and the next line does not
       * execute until this person's phone sends an event or five minutes pass.
       */
      const answered = await step.waitForEvent(`decision-${archetype}`, {
        event: decisionMade,
        /*
         * Pins the archetype as well as the rehearsal, which `match` cannot do:
         * `match: "data.rehearsalId"` would let a late or double tap on day 4
         * satisfy the day 12 park the moment the run arrives there, answering an
         * obstacle the person has not been shown. On a phone, at a demo, with
         * thirty people tapping, a duplicate tap is the expected case rather
         * than the exotic one.
         */
        if: `async.data.rehearsalId == event.data.rehearsalId && async.data.archetype == "${archetype}"`,
        timeout: "5m",
      });

      /** Null means the five minutes expired. Walking away is an answer. */
      const choice: Choice = answered
        ? {
            day: parkDay,
            archetype,
            key: answered.data.key,
            tactic: answered.data.tactic,
          }
        : {
            // "avoidance" even on first-miss, where it is not one of the three
            // options: not choosing is not one of the choices, and it costs what
            // skipping costs.
            day: parkDay,
            archetype,
            key: "timeout",
            tactic: "avoidance",
            timedOut: true,
          };
      choices.push(choice);

      // The row and the "we have moved on" ping, together and exactly once.
      await step.run(`resume-${archetype}`, async () => {
        const delta = deltaFor(choice.tactic);
        await recordDecision({
          rehearsalId,
          day: choice.day,
          archetype: choice.archetype,
          choiceKey: choice.key,
          tactic: choice.tactic,
          delta,
          timedOut: Boolean(choice.timedOut),
        });
        await Promise.all([
          inngest.realtime
            .publish(rehearsalChannel(rehearsalId).resumed, {
              day: choice.day,
              tactic: choice.tactic,
              delta,
              note: choice.timedOut ? TIMEOUT_NOTE : RESUME_NOTE[choice.tactic],
              timedOut: Boolean(choice.timedOut),
            })
            .catch(() => undefined),
          setStatus(rehearsalId, "running").catch(() => undefined),
        ]);
      });
    }

    // The tail: day 24 to day 30, with every choice in hand.
    const finalDays = trajectory({ goal: sentence, seed, textures, choices });
    await animate(finalDays, cursor, RUN_DAYS);

    // ---------------------------------------------------------------------
    // 3. The ruling. Arithmetic, not opinion.
    // ---------------------------------------------------------------------
    const ruled = await step.run("rule", async () => {
      const days = trajectory({ goal: sentence, seed, textures, choices });
      const v = verdict(days);
      await ruleRehearsal(rehearsalId, { trajectory: days, ...v, secondDraft: script.secondDraft });
      return { curve: days.map((d) => d.resolve), ...v };
    });

    await Promise.all([
      inngest.realtime
        .publish(rehearsalChannel(rehearsalId).verdict, {
          survived: ruled.survived,
          brokeOnDay: ruled.brokeOnDay,
          finalResolve: ruled.finalResolve,
          secondDraft: script.secondDraft,
          curve: ruled.curve,
        })
        .catch(() => undefined),
      // The room counter. Read fresh rather than incremented, because two runs
      // finishing in the same second must not race each other to the same number.
      tally()
        .then((t) => inngest.realtime.publish(tallyChannel.tally, t))
        .catch(() => undefined),
    ]);

    return {
      rehearsalId,
      survived: ruled.survived,
      brokeOnDay: ruled.brokeOnDay,
      finalResolve: ruled.finalResolve,
      scriptSource: briefed.source,
    };
  },
);

/**
 * One line per tactic, published on `resumed` so the screen can say what the
 * choice bought or cost in words rather than only in a number. These are
 * editorial, not model output — the same five sentences every run, because they
 * are claims about the model and the model does not change per person.
 */
const RESUME_NOTE: Record<Tactic, string> = {
  avoidance: "You skipped it. The behaviour, the cue and the self-image all go unpreserved.",
  floor: "You did the smallest version that still counts. The chain holds.",
  "re-anchor": "You moved the cue instead of the goal. That repairs more than today.",
  "fresh-start": "You waited for a clean start. Waiting costs more than the miss did.",
  renegotiate: "You shrank the goal to one you can hold. Sometimes that is the right answer.",
};

const TIMEOUT_NOTE =
  "Five minutes passed and nobody chose. Walking away is an answer — it scores as avoidance.";
