/**
 * The two pieces of the screen that can break silently.
 *
 * Everything else on this surface is visual — if a margin is wrong you can see
 * it. These two cannot be seen: a bad `normalizePulse` renders a plausible,
 * empty month, and a bad ratchet freezes the day counter forever. Both would
 * look like "the backend is slow" on stage, which is the worst possible thing
 * to be debugging in front of thirty people.
 */

import { describe, expect, it } from "vitest";
import { nextShownDay } from "@/components/use-pulse";
import { fixturePulse, normalizePulse } from "@/lib/fixture";
import { PARK_DAYS, RUN_DAYS } from "@/lib/types";

describe("nextShownDay", () => {
  it("walks forward one day at a time when it is close behind", () => {
    expect(nextShownDay(0, 1)).toBe(1);
    expect(nextShownDay(11, 12)).toBe(12);
    expect(nextShownDay(11, 15)).toBe(12);
  });

  it("closes most of a large gap in one step, leaving two days to beat out", () => {
    // Opening the page on a run that is already at day 28.
    expect(nextShownDay(0, 28)).toBe(26);
    expect(nextShownDay(26, 28)).toBe(27);
    expect(nextShownDay(27, 28)).toBe(28);
  });

  it("never runs ahead of the run, and comes back if the target drops", () => {
    // A new rehearsal in the same tab: the counter must not stay at 30.
    expect(nextShownDay(30, 0)).toBe(0);
  });

  it("always converges rather than oscillating", () => {
    for (const target of [0, 1, 4, 17, RUN_DAYS]) {
      let shown = 0;
      let steps = 0;
      while (shown !== target && steps < 100) {
        shown = nextShownDay(shown, target);
        steps++;
      }
      expect(shown).toBe(target);
    }
  });
});

describe("normalizePulse", () => {
  /** The exact JSON `/api/pulse/[id]` returns for a parked run. */
  const parkedFromRoute = {
    id: "abc",
    status: "parked",
    goal: "I want to read at least 10 pages a day",
    scriptSource: "groq",
    currentDay: PARK_DAYS["context-break"],
    of: RUN_DAYS,
    obstacles: [{ archetype: "collision", day: 4, prose: "x", options: [] }],
    awaiting: {
      archetype: "context-break",
      day: PARK_DAYS["context-break"],
      prose: "You are somewhere else this week.",
      options: [{ key: "a", label: "l", tactic: "floor" }],
    },
    days: [{ day: 1, resolve: 97.6, delta: -2.4, texture: "Day 1.", parked: false }],
    decisions: [],
    verdict: null,
  };

  it("reads the route's parked shape", () => {
    const p = normalizePulse(parkedFromRoute);
    expect(p.status).toBe("parked");
    expect(p.awaiting?.day).toBe(PARK_DAYS["context-break"]);
    expect(p.goal).toBe("I want to read at least 10 pages a day");
    expect(p.verdict).toBeNull();
  });

  it("reads 'ruled' as done and lifts secondDraft out of the verdict", () => {
    const p = normalizePulse({
      ...parkedFromRoute,
      status: "ruled",
      awaiting: null,
      currentDay: RUN_DAYS,
      verdict: {
        survived: false,
        brokeOnDay: 20,
        finalResolve: 0,
        secondDraft: "After dinner, …",
        curve: [100, 97],
      },
    });
    expect(p.status).toBe("done");
    expect(p.verdict).toEqual({
      survived: false,
      brokeOnDay: 20,
      finalResolve: 0,
    });
    expect(p.secondDraft).toBe("After dinner, …");
  });

  it("degrades instead of throwing on junk", () => {
    // A 404 body, an empty object, and nothing at all must all render as a
    // running run with no days rather than take the screen down.
    for (const junk of [{ error: "no such rehearsal" }, {}, null, undefined, 7]) {
      const p = normalizePulse(junk);
      expect(p.status).toBe("running");
      expect(p.trajectory).toEqual([]);
      expect(p.obstacles).toEqual([]);
      expect(p.verdict).toBeNull();
    }
  });

  it("trusts the day count it has numbers for", () => {
    // currentDay behind the trajectory would otherwise hide days that exist.
    const p = normalizePulse({
      currentDay: 1,
      days: [
        { day: 1, resolve: 9, delta: 0, texture: "", parked: false },
        { day: 2, resolve: 8, delta: -1, texture: "", parked: false },
      ],
    });
    expect(p.currentDay).toBe(2);
  });
});

describe("fixtures", () => {
  it("reaches every state the stage has to draw", () => {
    const running = fixturePulse("running");
    expect(running.status).toBe("running");
    expect(running.trajectory).toHaveLength(17);
    expect(running.awaiting).toBeNull();

    const parked = fixturePulse("parked");
    expect(parked.status).toBe("parked");
    expect(parked.awaiting?.options).toHaveLength(3);
    // The park the sheet opens on must be the day the run stopped on.
    expect(parked.awaiting?.day).toBe(parked.currentDay);

    const survived = fixturePulse("survived");
    expect(survived.verdict?.survived).toBe(true);
    expect(survived.trajectory).toHaveLength(RUN_DAYS);
    expect(survived.secondDraft).toBeTruthy();

    const broke = fixturePulse("broke");
    expect(broke.verdict?.survived).toBe(false);
    expect(broke.verdict?.brokeOnDay).toBeGreaterThan(0);
    // Zero is absorbing, so the curve must flat-line to day 30 rather than
    // stopping short — the chart draws the trajectory as-is.
    expect(broke.trajectory).toHaveLength(RUN_DAYS);
    expect(broke.trajectory[RUN_DAYS - 1].resolve).toBe(0);
  });

  it("round-trips through the normalizer unchanged", () => {
    // The fixture path and the network path must produce the same object, or
    // "it worked with ?state=" means nothing about the real run.
    const p = fixturePulse("parked");
    expect(normalizePulse({ ...p, days: p.trajectory })).toEqual(p);
  });
});
