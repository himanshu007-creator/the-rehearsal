/**
 * The three marks are hand-written JSON, not an export from After Effects, so
 * nothing upstream validates them. These are the invariants lottie-web actually
 * breaks on -- a group whose last item isn't a transform renders nothing at all,
 * and a colour outside 0..1 renders black.
 *
 * It does not prove they look right. Only eyes do that.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MARKS = ["held", "lost", "splash"] as const;

type Group = { ty: string; it?: Item[] };
type Item = { ty: string; k?: unknown; c?: { k: number[] }; it?: Item[] };

function load(name: string) {
  return JSON.parse(readFileSync(`public/lottie/${name}.json`, "utf8"));
}

describe.each(MARKS)("lottie: %s", (name) => {
  const doc = load(name);

  it("carries the fields the player reads first", () => {
    for (const k of ["v", "fr", "ip", "op", "w", "h", "layers"]) {
      expect(doc[k], `${name}.${k}`).toBeDefined();
    }
    expect(doc.op).toBeGreaterThan(doc.ip);
    expect(doc.layers.length).toBeGreaterThan(0);
  });

  it("gives every layer a complete transform", () => {
    for (const l of doc.layers) {
      for (const k of ["o", "p", "a", "s"]) {
        expect(l.ks[k], `${name} layer ${l.nm} ks.${k}`).toBeDefined();
      }
      expect(l.op).toBeGreaterThan(l.ip);
    }
  });

  it("ends every shape group with a transform", () => {
    // lottie-web silently renders nothing when the group transform is missing,
    // which is the single easiest way to hand-write a file that looks broken
    // but throws no error.
    for (const l of doc.layers) {
      for (const g of l.shapes as Group[]) {
        expect(g.ty).toBe("gr");
        const last = g.it?.[g.it.length - 1];
        expect(last?.ty, `${name} group ${JSON.stringify(g).slice(0, 40)}`).toBe("tr");
      }
    }
  });

  it("keeps colours in 0..1 with an alpha", () => {
    const seen: number[][] = [];
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) return void o.forEach(walk);
      if (o && typeof o === "object") {
        const r = o as Record<string, unknown>;
        if ((r.ty === "st" || r.ty === "fl") && r.c) {
          seen.push((r.c as { k: number[] }).k);
        }
        Object.values(r).forEach(walk);
      }
    };
    walk(doc.layers);
    expect(seen.length).toBeGreaterThan(0);
    for (const c of seen) {
      expect(c).toHaveLength(4);
      for (const ch of c) {
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(1);
      }
    }
  });

  it("keeps keyframe times ascending and inside the comp", () => {
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) return void o.forEach(walk);
      if (o && typeof o === "object") {
        const r = o as Record<string, unknown>;
        if (r.a === 1 && Array.isArray(r.k)) {
          const ts = (r.k as { t: number }[]).map((f) => f.t);
          expect(ts).toEqual([...ts].sort((x, y) => x - y));
          expect(Math.max(...ts)).toBeLessThanOrEqual(doc.op);
          for (const f of r.k as { s?: unknown }[]) expect(f.s).toBeDefined();
        }
        Object.values(r).forEach(walk);
      }
    };
    walk(doc.layers);
  });
});
