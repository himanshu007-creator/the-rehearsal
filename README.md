# The Rehearsal

**You fail in simulation so you don't fail in January.**

Type one sentence about what you want to change. A durable workflow runs your
next thirty days in about thirty-five seconds — and three times it stops dead
and waits for you, each time on a real reason resolutions end rather than a
hypothetical one. Day thirty gives you a verdict, a resolve curve, and your own
sentence rewritten with a cue baked into it.

Live: **https://the-rehearsal-omega.vercel.app**

## The three stops

Adherence doesn't fail to laziness. It fails to three specific things, and the
run parks on all three:

| Day | Archetype | What it is |
| --- | --- | --- |
| 4 | **Collision** | Something legitimately more important lands on the slot you promised. |
| 12 | **Context break** | Travel, guests, a changed routine. Habits are bound to their surroundings, so the room moving breaks the chain before willpower gets a vote. |
| 23 | **The morning after** | You already missed once. One miss measurably costs nothing; two in a row is where it ends — and restarting cleanly "on Monday" is the trap, not the fix. |

Each option maps to a named tactic with a published rationale, and the delta is
shown. They are not good and bad: `renegotiate` is sometimes correct and the app
says so, while `fresh-start` is the one that looks like discipline and isn't.

## About the numbers

Resolve is **an index, not a measurement**, and the verdict screen lists every
coefficient behind it with a note saying whether it came from published work or
is a calibrated guess. Two are real:

- A behaviour takes a median of **66 days** to become automatic, range 18–254
  ([Lally et al., 2010][lally]). Thirty days is deliberately short of it — that
  is the finding the app is built on, not a bug.
- Implementation intentions shaped *after X, I will Y* carry a medium-to-large
  effect across 94 studies ([Gollwitzer & Sheeran, 2006][gs]).

The trajectory is seeded on a hash of the goal text, so the same sentence always
replays identically. The LLM writes prose only; the verdict is computed from the
model and never depends on it. If Groq is slow, rate-limited or absent, a
hand-written library carries the whole run.

[lally]: https://doi.org/10.1002/ejsp.674
[gs]: https://doi.org/10.1016/S0065-2601(06)38002-1

## Stack

Next.js 16 (App Router, Cache Components) · [Inngest][i] for the durable run and
the `waitForEvent` parks · Neon Postgres over HTTP with Drizzle · Groq · GSAP ·
Lottie · Vercel.

[i]: https://www.inngest.com/

```
src/lib/resolve.ts            the model: pure, seeded, unit tested
src/lib/obstacles.ts          the fallback library, 3 archetypes x 8 categories
src/inngest/functions/        the thirty-day run and the one Groq call
src/app/api/pulse/[id]        JSON a browser or an agent can read a run from
src/components/ribbon.tsx     the thirty-day ribbon, shared by stage and landing
public/llms.txt               the model, stated plainly, for agents
```

## Running it

```bash
pnpm install
cp .env.example .env.local     # fill in the values; never commit them
pnpm db:push                   # create the tables in Neon
npx inngest-cli dev            # the local Inngest dev server
pnpm dev
```

`INNGEST_DEV=1` belongs in `.env.local` only — never in a deployed environment,
where the real signing key puts the app in cloud mode.

```bash
pnpm test        # the model, the pulse normaliser, and the Lottie files
pnpm typecheck
```

## Credits

Built in an afternoon for a GDG hackathon, 26 December 2026.
