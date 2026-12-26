/**
 * Tests for the model and the fallback library.
 *
 * These exist to protect claims, not coverage. Each block below corresponds to
 * something the UI says out loud — "a vague goal breaks", "the same sentence
 * replays the same month", "walking away scores as avoidance" — and if one of
 * them goes red, the app is lying to somebody.
 */

import { describe, expect, it } from "vitest";
import { MODEL_NOTES, deltaFor, seedFrom, trajectory, verdict } from "@/lib/resolve";
import { fallbackScript } from "@/lib/obstacles";
import {
  ARCHETYPES,
  PARK_DAYS,
  RUN_DAYS,
  TACTICS,
  type Choice,
  type Tactic,
} from "@/lib/types";

const TEXTURES = Array.from({ length: RUN_DAYS }, (_, i) => `Day ${i + 1}. A line.`);

/** Choices for the first n parks, in order, all mapped to one tactic. */
function choicesOf(...tactics: Tactic[]): Choice[] {
  return tactics.map((tactic, i) => ({
    day: PARK_DAYS[ARCHETYPES[i]],
    archetype: ARCHETYPES[i],
    key: "a",
    tactic,
  }));
}

function run(goal: string, choices: Choice[] = [], seed = seedFrom(goal)) {
  return trajectory({ goal, seed, textures: TEXTURES, choices });
}

const VAGUE = "I want to read more";
const CUED = "After I brush my teeth at 10pm I will read at least 5 minutes, even if I am tired";

describe("the shape of the sentence", () => {
  it("decays a vague goal faster than a cued one on the same seed", () => {
    const seed = 42;
    const vague = run(VAGUE, [], seed);
    const cued = run(CUED, [], seed);
    // Same noise, same choices (none), so the only difference is the sentence.
    expect(cued[RUN_DAYS - 1].resolve).toBeGreaterThan(vague[RUN_DAYS - 1].resolve);
    expect(cued[9].resolve).toBeGreaterThan(vague[9].resolve);
  });

  it("breaks a vague goal before day 30 under neutral choices", () => {
    // The headline finding: 30 days is short of the ~66-day median, so a
    // sentence with no cue and no floor does not survive a month. Checked
    // across seeds because one lucky month would not be a finding.
    for (let seed = 0; seed < 25; seed++) {
      const v = verdict(run(VAGUE, choicesOf("renegotiate", "renegotiate", "renegotiate"), seed));
      expect(v.survived).toBe(false);
      expect(v.brokeOnDay).toBeLessThan(RUN_DAYS);
    }
  });

  it("lets a well-formed goal with good choices survive", () => {
    for (let seed = 0; seed < 25; seed++) {
      const v = verdict(run(CUED, choicesOf("re-anchor", "floor", "floor"), seed));
      expect(v.survived).toBe(true);
      expect(v.finalResolve).toBeGreaterThan(0);
    }
  });

  it("does not credit 'I just want to' as a stated floor", () => {
    // "just" only counts in front of a quantity. Otherwise the most common way
    // of opening a goal would hand out free decay relief.
    const seed = 7;
    const announced = run("I just want to read more", [], seed);
    const floored = run("I want to read just five minutes a night", [], seed);
    expect(floored[RUN_DAYS - 1].resolve).toBeGreaterThan(announced[RUN_DAYS - 1].resolve);
  });

  it("does not read 'once a week' as a cue", () => {
    const seed = 7;
    const frequency = run("I want to go to the gym once a week", [], seed);
    const cue = run("Once I get to my desk I want to go to the gym", [], seed);
    expect(cue[RUN_DAYS - 1].resolve).toBeGreaterThan(frequency[RUN_DAYS - 1].resolve);
  });
});

describe("tactic deltas", () => {
  it("covers every tactic with a finite number", () => {
    for (const tactic of TACTICS) {
      expect(Number.isFinite(deltaFor(tactic))).toBe(true);
    }
  });

  it("encodes the rationale as an ordering", () => {
    // avoidance is the largest negative: nothing is preserved.
    expect(deltaFor("avoidance")).toBeLessThan(deltaFor("fresh-start"));
    // fresh-start is negative, and worse than the ~4.2 a plain missed day costs
    // — the repair is more expensive than the damage. That inequality is the
    // whole point of the day-23 card.
    expect(deltaFor("fresh-start")).toBeLessThan(-4.2);
    // re-anchor is the largest positive; floor is smaller but still positive.
    expect(deltaFor("re-anchor")).toBeGreaterThan(deltaFor("floor"));
    expect(deltaFor("floor")).toBeGreaterThan(0);
    // renegotiate is near-neutral: sometimes it is simply the right answer.
    expect(Math.abs(deltaFor("renegotiate"))).toBeLessThan(1);
  });

  it("leaves resolve higher after re-anchor than after avoidance", () => {
    const seed = 99;
    const anchored = run(CUED, choicesOf("re-anchor"), seed);
    const avoided = run(CUED, choicesOf("avoidance"), seed);
    const park = PARK_DAYS.collision;
    expect(anchored[park - 1].resolve).toBeGreaterThan(avoided[park - 1].resolve);
    expect(anchored[RUN_DAYS - 1].resolve).toBeGreaterThan(avoided[RUN_DAYS - 1].resolve);
  });

  it("scores a timeout as avoidance", () => {
    const seed = 5;
    const timedOut = trajectory({
      goal: CUED,
      seed,
      textures: TEXTURES,
      // Claims the best tactic, but they walked away. Walking away is an answer.
      choices: [
        { day: PARK_DAYS.collision, archetype: "collision", key: "c", tactic: "re-anchor", timedOut: true },
      ],
    });
    const avoided = run(CUED, choicesOf("avoidance"), seed);
    expect(timedOut[RUN_DAYS - 1].resolve).toBe(avoided[RUN_DAYS - 1].resolve);
  });
});

describe("trajectory invariants", () => {
  const cases: [string, Choice[]][] = [
    [VAGUE, []],
    [VAGUE, choicesOf("avoidance", "avoidance", "avoidance")],
    [CUED, choicesOf("re-anchor", "re-anchor", "re-anchor")],
    ["", []],
    ["get fit", choicesOf("fresh-start")],
  ];

  it("keeps resolve inside 0..100 everywhere", () => {
    for (const [goal, choices] of cases) {
      for (let seed = 0; seed < 10; seed++) {
        for (const day of run(goal, choices, seed)) {
          expect(day.resolve).toBeGreaterThanOrEqual(0);
          expect(day.resolve).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it("returns RUN_DAYS days for partial choices, including none at all", () => {
    for (let n = 0; n <= 3; n++) {
      const choices = choicesOf(...(["floor", "floor", "floor"] as Tactic[]).slice(0, n));
      const days = run(CUED, choices);
      expect(days).toHaveLength(RUN_DAYS);
      expect(days.map((d) => d.day)).toEqual(
        Array.from({ length: RUN_DAYS }, (_, i) => i + 1),
      );
    }
  });

  it("never changes the days before a park when a later choice arrives", () => {
    // W redraws the chart on every event. A past that flickers reads as a bug.
    const none = run(CUED, []);
    const one = run(CUED, choicesOf("re-anchor"));
    const two = run(CUED, choicesOf("re-anchor", "floor"));
    const beforeFirst = PARK_DAYS.collision - 1;
    const beforeSecond = PARK_DAYS["context-break"] - 1;
    expect(one.slice(0, beforeFirst)).toEqual(none.slice(0, beforeFirst));
    expect(two.slice(0, beforeSecond)).toEqual(one.slice(0, beforeSecond));
  });

  it("replays the same sentence identically", () => {
    const a = run(VAGUE, choicesOf("floor", "avoidance"));
    const b = run(VAGUE, choicesOf("floor", "avoidance"));
    expect(b).toEqual(a);
    // ...and the seed is derived from the text, not from anything ambient.
    expect(seedFrom(VAGUE)).toBe(seedFrom(` ${VAGUE.toUpperCase()} `));
    expect(seedFrom(VAGUE)).not.toBe(seedFrom(CUED));
    expect(Number.isInteger(seedFrom(VAGUE))).toBe(true);
  });

  it("marks exactly the three park days", () => {
    const parked = run(CUED, []).filter((d) => d.parked).map((d) => d.day);
    expect(parked).toEqual([...Object.values(PARK_DAYS)].sort((a, b) => a - b));
  });

  it("applies a choice on its park day even when the event's day is stale", () => {
    const seed = 11;
    const correct = run(CUED, choicesOf("re-anchor"), seed);
    const stale = trajectory({
      goal: CUED,
      seed,
      textures: TEXTURES,
      choices: [{ day: 999, archetype: "collision", key: "c", tactic: "re-anchor" }],
    });
    expect(stale).toEqual(correct);
  });

  it("takes textures from the array and falls back rather than throwing", () => {
    expect(run(CUED, [])[6].texture).toBe(TEXTURES[6]);
    const short = trajectory({ goal: CUED, seed: 1, textures: ["only one"], choices: [] });
    expect(short).toHaveLength(RUN_DAYS);
    expect(short[0].texture).toBe("only one");
    expect(short[RUN_DAYS - 1].texture).toContain(`Day ${RUN_DAYS}`);
  });

  it("reports deltas that add up to the line on screen", () => {
    const days = run(CUED, choicesOf("re-anchor", "floor", "renegotiate"));
    let resolve = 100;
    for (const day of days) {
      resolve = Math.round((resolve + day.delta) * 10) / 10;
      expect(resolve).toBeCloseTo(day.resolve, 5);
    }
  });
});

describe("verdict", () => {
  it("names the first day resolve hit zero", () => {
    const days = run(VAGUE, []);
    const v = verdict(days);
    const firstZero = days.findIndex((d) => d.resolve <= 0);
    expect(firstZero).toBeGreaterThanOrEqual(0);
    expect(v.brokeOnDay).toBe(firstZero + 1);
    expect(v.survived).toBe(false);
    // Nothing before that day was ever at zero — it is the *first* crossing.
    expect(days.slice(0, firstZero).every((d) => d.resolve > 0)).toBe(true);
  });

  it("reports null and the final resolve when the run survives", () => {
    const days = run(CUED, choicesOf("re-anchor", "floor", "floor"));
    const v = verdict(days);
    expect(v.brokeOnDay).toBeNull();
    expect(v.survived).toBe(true);
    expect(v.finalResolve).toBe(days[RUN_DAYS - 1].resolve);
  });
});

describe("MODEL_NOTES", () => {
  it("publishes every coefficient with a label, a value and a reason", () => {
    expect(MODEL_NOTES.length).toBeGreaterThan(10);
    for (const note of MODEL_NOTES) {
      expect(note.label.length).toBeGreaterThan(0);
      expect(note.value.length).toBeGreaterThan(0);
      expect(note.note.length).toBeGreaterThan(0);
    }
  });

  it("shows all five tactic deltas and cites Lally", () => {
    const labels = MODEL_NOTES.map((n) => n.label.toLowerCase()).join(" | ");
    for (const tactic of TACTICS) {
      expect(labels).toContain(tactic);
    }
    expect(MODEL_NOTES.map((n) => n.note).join(" ")).toContain("Lally");
  });
});

describe("fallbackScript", () => {
  /** One representative sentence per category, plus one that matches nothing. */
  const GOALS = [
    "I want to go to the gym four times a week",
    "I want to be asleep by 11pm",
    "I want to stop checking Slack in bed",
    "I want to study for two hours every evening",
    "I want to stop overspending on takeaway and save money",
    "I want to cook dinner instead of ordering in",
    "I want to call my mother more often",
    "I want to write every morning",
    "qwertyuiop zxcvbnm",
    "",
  ];

  it("returns a complete, valid Script for every category", () => {
    for (const goal of GOALS) {
      const script = fallbackScript(goal);

      expect(script.obstacles).toHaveLength(ARCHETYPES.length);
      expect(script.obstacles.map((o) => o.archetype)).toEqual([...ARCHETYPES]);
      expect(script.obstacles.map((o) => o.day)).toEqual(
        ARCHETYPES.map((a) => PARK_DAYS[a]),
      );

      for (const obstacle of script.obstacles) {
        expect(obstacle.prose.length).toBeGreaterThan(40);
        expect(obstacle.options).toHaveLength(3);
        expect(obstacle.options.map((o) => o.key)).toEqual(["a", "b", "c"]);
        for (const option of obstacle.options) {
          expect(TACTICS).toContain(option.tactic);
          expect(option.label.length).toBeGreaterThan(0);
          // The brief caps these at ~90 characters so three fit on a phone.
          expect(option.label.length).toBeLessThanOrEqual(90);
        }
        // Three distinct tactics per card, or one of the options is dead weight.
        expect(new Set(obstacle.options.map((o) => o.tactic)).size).toBe(3);
      }

      expect(script.textures).toHaveLength(RUN_DAYS);
      script.textures.forEach((texture, i) => {
        expect(texture).toContain(`Day ${i + 1}.`);
        expect(texture.length).toBeGreaterThan(12);
      });

      expect(script.secondDraft.length).toBeGreaterThan(20);
    }
  });

  it("offers the right tactics for each archetype", () => {
    const script = fallbackScript("I want to write every morning");
    const byArchetype = Object.fromEntries(
      script.obstacles.map((o) => [o.archetype, o.options.map((x) => x.tactic)]),
    );
    // Day 4 and day 12 are both dodge / shrink / move.
    expect(byArchetype.collision).toEqual(["avoidance", "floor", "re-anchor"]);
    expect(byArchetype["context-break"]).toEqual(["avoidance", "floor", "re-anchor"]);
    // Day 23's tempting wrong answer is the clean restart, not the dodge.
    expect(byArchetype["first-miss"]).toEqual(["fresh-start", "floor", "renegotiate"]);
  });

  it("routes the eight categories to eight different scripts", () => {
    // If a keyword list or its ordering breaks, this is what catches it.
    const prose = GOALS.slice(0, 8).map((g) => fallbackScript(g).obstacles[0].prose);
    expect(new Set(prose).size).toBe(8);
  });

  it("builds a second draft with a cue in front and a floor behind", () => {
    const draft = fallbackScript("I want to stop checking Slack in bed").secondDraft;
    expect(draft).toMatch(/^After dinner/);
    expect(draft).toContain("stop checking");
    // The "I want to" announcement carries no information and comes off.
    expect(draft).not.toContain("I want to");
    expect(draft.trimEnd().endsWith(".")).toBe(true);
  });

  it("is deterministic and tints prose with chips without breaking the shape", () => {
    const plain = fallbackScript("I want to study every evening");
    expect(fallbackScript("I want to study every evening")).toEqual(plain);

    const tinted = fallbackScript("I want to study every evening", {
      who: "student",
      home: "hostel",
      eats: "placements",
    });
    expect(tinted.obstacles[0].prose.length).toBeGreaterThan(plain.obstacles[0].prose.length);
    expect(tinted.obstacles[1].prose.length).toBeGreaterThan(plain.obstacles[1].prose.length);
    expect(tinted.textures).toHaveLength(RUN_DAYS);
    expect(tinted.obstacles).toHaveLength(ARCHETYPES.length);
  });

  it("feeds trajectory a month that runs end to end", () => {
    // The actual integration: fallback script in, thirty days out.
    const goal = "I want to stop checking Slack in bed";
    const script = fallbackScript(goal);
    const days = trajectory({
      goal: script.secondDraft,
      seed: seedFrom(goal),
      textures: script.textures,
      choices: choicesOf("re-anchor", "floor", "floor"),
    });
    expect(days).toHaveLength(RUN_DAYS);
    expect(days[0].texture).toBe(script.textures[0]);
    // The second draft has a cue and a floor bolted on, so it should hold.
    expect(verdict(days).survived).toBe(true);
  });
});
