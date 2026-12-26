/**
 * One icon per archetype.
 *
 * Stroke-only, 1.5 px, 24-box, `currentColor` — the same drawing language as
 * the rules and the resolve curve, so they read as part of the page rather than
 * as clip art dropped onto it. Each one is the idea, not a decoration:
 *
 *   collision      something arrives and knocks the slot off its line
 *   context-break  the frame moves, and the habit is left in the old one
 *   first-miss     a chain with one gap in it, still going
 *
 * `aria-hidden` throughout: every one sits beside a heading that already says
 * the same thing in words.
 */

const BASE = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function CollisionIcon({ className = "" }: { className?: string }) {
  return (
    <svg {...BASE} className={className}>
      {/* the slot you promised, going along fine */}
      <path d="M2.5 12h6.5" />
      {/* where it ends up instead */}
      <path d="M9 12l4.5 8" />
      {/* the thing that hit it, with its head at the point of contact */}
      <path d="M21 4.5l-6.2 6.2" opacity="0.75" />
      <path d="M14.8 10.7l4.3-.7M14.8 10.7l.7-4.3" opacity="0.75" />
    </svg>
  );
}

export function ContextBreakIcon({ className = "" }: { className?: string }) {
  return (
    <svg {...BASE} className={className}>
      {/* the routine the habit was bound to */}
      <rect x="2.5" y="3.5" width="11" height="11" rx="2.5" />
      <circle cx="8" cy="9" r="1.6" fill="currentColor" stroke="none" />
      {/* the context you moved into, which has no slot in it yet */}
      <rect
        x="10.5"
        y="9.5"
        width="11"
        height="11"
        rx="2.5"
        strokeDasharray="2.5 2.5"
        opacity="0.75"
      />
    </svg>
  );
}

export function FirstMissIcon({ className = "" }: { className?: string }) {
  return (
    <svg {...BASE} className={className}>
      <path d="M2.5 12h19" opacity="0.35" />
      <circle cx="4" cy="12" r="1.9" fill="currentColor" stroke="none" />
      <circle cx="9.3" cy="12" r="1.9" fill="currentColor" stroke="none" />
      {/* the one you missed -- hollow, and the chain carries on past it */}
      <circle cx="14.6" cy="12" r="1.9" />
      <circle cx="20" cy="12" r="1.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Keyed the same way the archetypes are, so the landing can look one up. */
export const ARCHETYPE_ICON = {
  collision: CollisionIcon,
  "context-break": ContextBreakIcon,
  "first-miss": FirstMissIcon,
} as const;
