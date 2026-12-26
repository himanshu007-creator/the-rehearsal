import Groq from "groq-sdk";
import { z } from "zod";
import { fallbackScript } from "@/lib/obstacles";
import {
  ARCHETYPES,
  PARK_DAYS,
  RUN_DAYS,
  TACTICS,
  type Archetype,
  type Chips,
  type Script,
  type Tactic,
} from "@/lib/types";

/**
 * The one model call in the whole product.
 *
 * It writes prose and nothing else: three obstacles for this person's actual
 * life, thirty one-line day textures, and a second draft of their sentence with
 * a cue baked in. The verdict is arithmetic in `resolve.ts` and never consults
 * this file — which is why every failure here is survivable. A timeout, a rate
 * limit, malformed JSON, a tactic mapped to the wrong archetype, no API key at
 * all: each one returns `fallbackScript()` and the run proceeds identically,
 * just with generic prose and `scriptSource: "fallback"` on the row so the UI
 * can be honest about where the words came from.
 */

/**
 * The model id. One constant, trivially swapped — pass `GROQ_MODEL` in the env to
 * override without a deploy.
 *
 * `openai/gpt-oss-120b` is a reasoning model, hence `reasoning_effort: "low"`
 * below: at default effort it spends its latency budget thinking about a writing
 * task that does not need it.
 */
export const GROQ_MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-120b";

/**
 * Hard ceiling on the call. The scribe runs before day 1 ticks, so this is dead
 * time on screen — but ~800-1200 output tokens at low reasoning effort lands
 * around 2-4s, and a 3s ceiling would push most honest runs into the fallback,
 * which defeats the point of having a model at all. Enforced by the SDK's own
 * per-request timeout with `maxRetries: 0`, so 6s is 6s and not 6s per attempt.
 */
export const SCRIBE_TIMEOUT_MS = 6_000;

/**
 * Which tactics each obstacle's three options must map to.
 *
 * The model writes the labels; it does not get to decide what they mean. These
 * sets are what `resolve.ts` prices, so a returned option carrying a tactic that
 * is not in its archetype's set is a script we cannot score — we fall back
 * rather than quietly renaming it.
 *
 * `first-miss` is the asymmetric one on purpose: the day after a miss, the trap
 * is `fresh-start` ("I'll restart Monday"), not avoidance.
 */
const REQUIRED_TACTICS: Record<Archetype, Tactic[]> = {
  collision: ["avoidance", "floor", "re-anchor"],
  "context-break": ["avoidance", "floor", "re-anchor"],
  "first-miss": ["fresh-start", "floor", "renegotiate"],
};

/** Stable option keys. The event carries these, never the label text. */
const OPTION_KEYS = ["a", "b", "c"] as const;

/**
 * Shape-checks the model's JSON. Anything that fails here is a fallback — a
 * script with 29 textures or two options on an obstacle would break the walk
 * thirty seconds later, somewhere much harder to read than this line.
 */
/**
 * Make a textures array exactly RUN_DAYS long.
 *
 * Too many is the common failure (the model keeps going), too few is rarer. Both
 * are repaired from the fallback rather than thrown, because a day texture is
 * one quiet line of flavour and losing three good obstacles over it is a bad
 * trade. Returns the fallback's own textures when nothing usable came back.
 */
function normaliseTextures(
  textures: string[] | undefined,
  goal: string,
  chips?: Chips,
): string[] {
  const spare = fallbackScript(goal, chips).textures;
  if (!textures?.length) return spare;
  if (textures.length >= RUN_DAYS) return textures.slice(0, RUN_DAYS);
  return [...textures, ...spare.slice(textures.length)];
}

const scriptSchema = z.object({
  obstacles: z
    .array(
      z.object({
        archetype: z.enum(ARCHETYPES),
        prose: z.string().min(20).max(400),
        options: z
          .array(
            z.object({
              label: z.string().min(3).max(120),
              tactic: z.enum(TACTICS),
            }),
          )
          .length(3),
      }),
    )
    .length(3),
  /*
   * Deliberately loose, where `obstacles` above is strict.
   *
   * Observed on a live run: gpt-oss-120b wrote three good obstacles, then
   * overran the textures array and stopped before `secondDraft`, and an exact
   * `.length(30)` threw the whole thing away -- including prose that was better
   * than the fallback's. The obstacles are the product; the textures are
   * flavour and the second draft has a perfectly good template. So the tail is
   * repaired in `normalise()` rather than used as grounds for rejection.
   */
  textures: z.array(z.string().min(3).max(140)).optional(),
  secondDraft: z.string().min(10).max(240).optional(),
});

/**
 * Does this sentence remove a behaviour rather than add one?
 *
 * Classified here rather than by the model, because asking it to classify and
 * then act on its own classification does not work: gpt-oss-120b was told the
 * approach/cessation distinction in plain English and still wrote, for "stop
 * scrolling Instagram till 2am", a `re-anchor` option reading "move scrolling to
 * after the group ends" -- rescheduling the habit it was supposed to be ending,
 * and an `avoidance` option reading "skip the habit", which is the goal. A regex
 * and two hard-coded briefs are duller and they are right.
 */
const CESSATION =
  /\b(stop|quit|cut (down|back)|give up|avoid|no more|fewer|less|reduce|get off|abstain|stay off|break the habit)\b/i;

function isCessation(goal: string): boolean {
  return CESSATION.test(goal);
}

/** For "stop X" sentences, where the thing named is the enemy, not the habit. */
const CESSATION_BRIEF = [
  "This is a CESSATION sentence: they are trying to STOP doing something. The behaviour their sentence names is the ENEMY, not the thing being protected. What they are protecting is its absence.",
  "So, on every card: `avoidance` means they GIVE IN and do it. Never write `avoidance` as resisting, skipping or abstaining from the named behaviour -- that is success, and labelling success as the worst option breaks the product.",
  "`re-anchor` means they change the surroundings so the moment stops triggering it: the phone charges in another room, the cigarettes are not in the house, the route home avoids the shop. Never move the unwanted behaviour to a different time. Rescheduling the problem is not re-anchoring.",
  "Worked example, for \"I want to stop scrolling Instagram till 2am\", the collision card:",
  '  prose: "Results drop at 11pm and the group chat will not stop. Your phone is the only way to find out."',
  '  avoidance: "Stay in the chat. You will sleep when it dies down."',
  '  floor: "Read it once, reply once, then the phone goes face down."',
  '  re-anchor: "Charge the phone in the kitchen and read the chat on your laptop at 11pm only."',
].join("\n");

/** For "do X" sentences, where the thing named is the habit to protect. */
const APPROACH_BRIEF = [
  "This is an APPROACH sentence: they are trying to START doing something. The behaviour their sentence names is the thing being protected.",
  "So, on every card: `avoidance` means the thing does not happen today. `re-anchor` means it still happens, attached to a different and still-reliable moment.",
  "Worked example, for \"I want to walk every evening\", the collision card:",
  '  prose: "A release slips and the call runs past nine. It is dark and you have not eaten."',
  '  avoidance: "Write tonight off. You will go tomorrow."',
  '  floor: "Shoes on, to the end of the street and back."',
  '  re-anchor: "Walk after lunch tomorrow instead, and keep it there."',
].join("\n");

const SYSTEM = [
  "You write simulation scripts for a product called The Rehearsal, which shows a person how their next thirty days with a new habit actually goes.",
  "You write in plain, concrete, second person English. 'You open the laptop', not 'the user opens the laptop'.",
  "Pure English only. No Hinglish, no transliterated words, no emoji, no markdown, no exclamation marks.",
  "Specificity is the whole job. A final-year student in a hostel during placement season gets placement-season specifics: the 9pm group call about a coding round, the roommate's alarm, the OA deadline. A shift worker gets shifts. Never write a generic obstacle when the context tells you a real one.",
  "You are not encouraging and you are not cruel. You describe what happens.",
  "Return a single JSON object and nothing else.",
].join(" ");

/** The per-run prompt: their sentence, their context, and the fixed skeleton. */
function userPrompt(input: { goal: string; chips?: Chips; extraContext?: string }): string {
  const { goal, chips, extraContext } = input;
  const cessation = isCessation(goal);

  const context = [
    chips?.who && `They are: ${chips.who}.`,
    chips?.home && `They live: ${chips.home}.`,
    chips?.eats && chips.eats !== "nothing" && `What eats their time: ${chips.eats}.`,
    extraContext && `In their own words: "${extraContext}"`,
  ]
    .filter(Boolean)
    .join(" ");

  // The archetype brief. Days and archetypes are ours; only the prose is theirs.
  const obstacleBrief = ARCHETYPES.map((a) => {
    const meaning = {
      collision:
        "a legitimate competing obligation lands exactly on the habit's slot — not laziness, a real conflict they would be reasonable to accept",
      "context-break":
        "the setting the habit lives in disappears for a few days: travel, guests, a broken routine, somewhere else to sleep",
      "first-miss":
        "they missed yesterday for the first time. This is the morning after, and the question is what one miss means",
    }[a];
    return `- "${a}" on day ${PARK_DAYS[a]}: ${meaning}. Its three options must map to exactly these tactics, in this order: ${REQUIRED_TACTICS[a].join(", ")}.`;
  }).join("\n");

  return [
    `Their sentence: "${goal}"`,
    context ? `Their life: ${context}` : "Their life: they told us nothing. Keep the obstacles universal rather than inventing a job or a city.",
    "",
    "Write three obstacles, in this order:",
    obstacleBrief,
    "",
    /*
     * The single most important paragraph in this prompt.
     *
     * Roughly half of all resolutions are cessation goals -- stop scrolling,
     * quit smoking, no sugar -- and on those, "skip it today" is catastrophically
     * ambiguous: the model reads "it" as the bad habit, so it writes "don't check
     * Slack at all" and labels that `avoidance`, the worst delta in the model.
     * The app then punishes the right answer. Observed on the very first live run
     * before this was added. So the tactics are defined against THE RESOLUTION,
     * never against the behaviour the sentence happens to name.
     */
    cessation ? CESSATION_BRIEF : APPROACH_BRIEF,
    "",
    "Tactic meanings, so the labels match what the model of behaviour will price them as:",
    '- avoidance: they give up on the resolution for today. On an approach goal that means not doing the thing. On a cessation goal that means letting the old habit happen. This is always the worst option on the card, so never write it as the sensible or healthy choice.',
    '- floor: they hold the resolution at its smallest honest version. On an approach goal, the five-minute version. On a cessation goal, a bounded limit rather than a lapse — one glance instead of an hour.',
    '- re-anchor: they keep the resolution and move its cue, attaching it to a different, still-reliable moment. This is always the strongest option on the card.',
    '- fresh-start: they stop now and promise to restart cleanly at a boundary (Monday, the first).',
    '- renegotiate: they permanently change the goal itself to a smaller one they can actually hold.',
    "",
    "Sanity check before you answer: on a cessation goal, the `avoidance` label must describe giving in to the habit, and must never read like successfully resisting it. If your `avoidance` option sounds like the healthy choice, you have inverted the card — rewrite it.",
    "",
    `Also write ${RUN_DAYS} day textures: one short line per day, index 0 is day 1. Each is one plain sentence about that day with this habit — ordinary, varied, quiet. These are read one per second, so keep them under about twelve words. Do not number them and do not write "Day 5:".`,
    "",
    'Also write secondDraft: their sentence rewritten with a cue baked into it, in the form "After <a thing that already happens every day>, I will <the smallest honest version>". Keep their own words where you can.',
    "",
    "Return JSON of exactly this shape:",
    // secondDraft before textures on purpose: a truncated response should lose
    // the thirty-line array, which we can repair, not the one-line rewrite.
    '{"obstacles":[{"archetype":"collision","prose":"...","options":[{"label":"...","tactic":"avoidance"},{"label":"...","tactic":"floor"},{"label":"...","tactic":"re-anchor"}]}, ...two more...],"secondDraft":"...","textures":["...", "...exactly 30, no more..."]}',
    "",
    "Option labels are second person, under ninety characters, and read like something a person would tap.",
  ].join("\n");
}

/**
 * The call itself. Throws on anything at all; the caller turns every throw into
 * the same fallback, so there is no error handling to get wrong in here.
 */
async function askGroq(input: {
  goal: string;
  chips?: Chips;
  extraContext?: string;
}): Promise<Script> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY is not set");

  // Constructed per call rather than at module load, so a missing key is a
  // fallback on one run instead of a crash when the route file is imported.
  const groq = new Groq({ apiKey, timeout: SCRIBE_TIMEOUT_MS, maxRetries: 0 });

  const completion = await groq.chat.completions.create({
    model: GROQ_MODEL,
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: userPrompt(input) },
    ],
    response_format: { type: "json_object" },
    // Low, not none: the model still needs to hold thirty days in order, but it
    // does not need to deliberate about a writing task inside a 6s budget.
    reasoning_effort: "low",
    temperature: 0.8,
    max_completion_tokens: 3000,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("empty completion");

  const parsed = scriptSchema.parse(JSON.parse(content));

  // Archetypes must come back in our order. We could sort them, but a model that
  // returned them shuffled has probably also written the wrong prose for each
  // slot, and generic-but-correct beats specific-but-misfiled.
  parsed.obstacles.forEach((o, i) => {
    if (o.archetype !== ARCHETYPES[i]) {
      throw new Error(`obstacle ${i} is "${o.archetype}", expected "${ARCHETYPES[i]}"`);
    }
    const got = o.options.map((opt) => opt.tactic).join(",");
    const want = REQUIRED_TACTICS[o.archetype].join(",");
    if (got !== want) throw new Error(`"${o.archetype}" tactics came back as ${got}, expected ${want}`);
  });

  // Days and keys are ours, not the model's: it never saw PARK_DAYS and has no
  // business deciding which day an obstacle lands on.
  return {
    obstacles: parsed.obstacles.map((o) => ({
      archetype: o.archetype,
      day: PARK_DAYS[o.archetype],
      prose: o.prose,
      options: o.options.map((opt, i) => ({
        key: OPTION_KEYS[i],
        label: opt.label,
        tactic: opt.tactic,
      })),
    })),
    // Tail repaired against the fallback, which always has 30 of everything.
    textures: normaliseTextures(parsed.textures, input.goal, input.chips),
    secondDraft: parsed.secondDraft ?? fallbackScript(input.goal, input.chips).secondDraft,
  };
}

/**
 * Get the whole run's script. Never throws.
 *
 * `source` is persisted and shown, because a product that claims an AI wrote
 * something it did not is a worse product than one that admits the model timed
 * out.
 */
export async function briefTheScribe(input: {
  goal: string;
  chips?: Chips;
  extraContext?: string;
}): Promise<{ script: Script; source: "groq" | "fallback" }> {
  try {
    return { script: await askGroq(input), source: "groq" };
  } catch (err) {
    // Logged, not rethrown. A run whose prose is generic is still a run; a run
    // that died because a model was slow is a demo that did not happen.
    console.warn("[scribe] falling back:", err instanceof Error ? err.message : err);
    return { script: fallbackScript(input.goal, input.chips), source: "fallback" };
  }
}
