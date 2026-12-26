/**
 * Motion guards, shared.
 *
 * One copy of this so two agents do not ship two different ideas of what
 * "reduced motion" means. The CSS in globals.css handles transitions and
 * keyframes; GSAP ignores CSS media queries, so anything scripted asks here.
 */

/** True when the person has asked their OS for less movement. SSR-safe. */
export function prefersReduced(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Seconds a tween should take. Returns ~0 under reduced motion, so a timeline
 * still runs and still fires its callbacks — it just arrives immediately.
 * Jumping to the end state is right; skipping the tween and leaving the element
 * at its start state is a bug that looks like a preference.
 */
export function dur(seconds: number): number {
  return prefersReduced() ? 0.001 : seconds;
}

/** Per-item stagger, collapsed to nothing under reduced motion. */
export function stagger(seconds = 0.07): number {
  return prefersReduced() ? 0 : seconds;
}

/** The one easing in the app. */
export const EASE = "power2.out";

/** How long each simulated day holds on screen before the next ping. */
export const DAY_BEAT_MS = 700;
