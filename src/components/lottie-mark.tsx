"use client";

/**
 * The three animated moments.
 *
 * `next/dynamic` keeps lottie-web out of every bundle until a mark is actually
 * on screen — it is comfortably the largest thing this app could ship, and the
 * landing page and the running stage never need it. The animation JSON is not
 * imported either: lottie-react v3 takes a URL in `src` and fetches it itself,
 * so the three files stay in /public and out of the module graph entirely.
 *
 * Always `aria-hidden`. These are mood, never information — everything they say
 * is also said in text beside them.
 */

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { prefersReduced } from "@/lib/motion";

const Lottie = dynamic(async () => (await import("lottie-react")).Lottie, {
  ssr: false,
});

/** Which moment. The three files are fixed; nothing here guesses a path. */
export type Mark = "splash" | "held" | "lost";

/**
 * Intrinsic size and final frame per file, read off the JSON. The frame number
 * is only used under reduced motion, to park the animation at its end state.
 */
const MARKS: Record<Mark, { size: number; lastFrame: number }> = {
  splash: { size: 240, lastFrame: 120 },
  held: { size: 240, lastFrame: 90 },
  lost: { size: 240, lastFrame: 90 },
};

export function LottieMark({
  mark,
  size,
  className = "",
  playOnView = false,
}: {
  mark: Mark;
  /** Rendered size in px. Defaults to the file's own. */
  size?: number;
  className?: string;
  /**
   * Hold the mark until it is scrolled to. On the verdict screen the mark is
   * already in view when it mounts, so the default is to play at once; halfway
   * down the landing page that would mean every mark finishes unwatched.
   */
  playOnView?: boolean;
}) {
  const { size: intrinsic, lastFrame } = MARKS[mark];
  const box = size ?? intrinsic;
  const host = useRef<HTMLDivElement>(null);

  // Safe to read during render: this component only ever renders on the client
  // (`ssr: false`), so there is no server pass to disagree with.
  const reduced = prefersReduced();

  // Mounting on view rather than toggling `autoplay` is both simpler and
  // cheaper: the player is constructed already running, and lottie-web is not
  // fetched at all for a mark nobody scrolls to.
  const [shown, setShown] = useState(!playOnView);

  useEffect(() => {
    if (shown || !host.current) return;
    // No IntersectionObserver (old browser, odd webview) means show it rather
    // than hide it forever. A missing animation is worse than an early one.
    if (typeof IntersectionObserver === "undefined") return setShown(true);

    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    io.observe(host.current);
    return () => io.disconnect();
  }, [shown]);

  return (
    <div
      ref={host}
      aria-hidden
      className={className}
      style={{ width: box, height: box }}
    >
      {shown && (
        <Lottie
          src={`/lottie/${mark}.json`}
          // The ambient breathe is the only loop in the app, and only while the
          // run is genuinely parked. One thing breathing at a time, never two.
          loop={mark === "splash" && !reduced}
          autoplay={!reduced}
          // Under reduced motion the mark still arrives, it just arrives
          // finished: pinning the segment to the last two frames holds the
          // resolved shape instead of an empty frame zero.
          segment={reduced ? [lastFrame - 1, lastFrame] : undefined}
          style={{ width: "100%", height: "100%" }}
        />
      )}
    </div>
  );
}
