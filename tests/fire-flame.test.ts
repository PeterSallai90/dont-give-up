import { describe, expect, it } from "vitest";
import { createFlame, draughtTicks } from "../src/minigames/fire/flame";
import { FIRE_RULES, FIRE_VALUES } from "../src/minigames/fire/values";
import { seeded } from "../src/minigames/round/random";
import type { GameMode } from "../src/minigames/types";
import { MODES } from "./helpers/fire-bots";

interface Sample {
  strength: number;
  inBand: number;
  caught: number;
  draught: { shown: number; total: number } | undefined;
}

/** A whole round with a given blowing pattern: the state after each tick. */
function trace(mode: GameMode, seed: number, blowing: (t: number) => boolean): Sample[] {
  const f = createFlame(mode, seed);
  return Array.from({ length: 1500 }, (_, t) => {
    f.step(blowing(t));
    expect(f.tick).toBe(t + 1);
    return {
      strength: f.strength,
      inBand: f.inBand,
      caught: f.caught,
      draught: f.draught && { ...f.draught },
    };
  });
}

/** The ticks at which the flame fell by about a draught in one step. */
const drops = (s: Sample[]): number[] =>
  s.flatMap((x, i) => (i > 0 && (s[i - 1] as Sample).strength - x.strength > 2 ? [i] : []));

/** Blows about half the time, so the flame has room to drop. */
const half = (t: number): boolean => t % 60 < 38;

describe("#21: the random numbers of a round", () => {
  it("seeded() is mulberry32, the same for the same seed, within 0 and 1", () => {
    const mulberry32 = (seed: number): (() => number) => {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    for (const seed of [0, 1, 42, 4294967295]) {
      const a = seeded(seed);
      const b = mulberry32(seed);
      for (let i = 0; i < 20; i++) expect(a()).toBe(b());
    }
  });
});

describe("#21: the flame", () => {
  it("starts at the start value, nothing caught, nothing counted", () => {
    for (const mode of MODES) {
      const f = createFlame(mode, 1);
      expect(f.tick).toBe(0);
      expect(f.strength).toBe(FIRE_RULES.startFlame);
      expect(f.inBand).toBe(0);
      expect(f.caught).toBe(0);
      expect(f.draught).toBeUndefined();
    }
  });

  it("follows the step order of the plan: speed, strength, draught, then the count", () => {
    for (const mode of MODES) {
      const v = FIRE_VALUES[mode];
      const seed = 7;
      const got = trace(mode, seed, half);
      const hits = drops(got);
      expect(hits).toHaveLength(v.draughts.length);
      const k = 1 - Math.exp(-(1 / 60) / FIRE_RULES.smoothing);
      let speed = 0;
      let s: number = FIRE_RULES.startFlame;
      let inBand = 0;
      for (let t = 0; t < 1500; t++) {
        speed += ((half(t) ? v.rise : -v.fall) - speed) * k;
        s = Math.min(100, Math.max(0, s + speed / 60));
        if (hits.includes(t)) s = Math.max(0, s - v.drop);
        if (t >= FIRE_RULES.warmupTicks && s >= v.lo && s <= v.hi) inBand++;
        expect((got[t] as Sample).strength).toBeCloseTo(s, 9);
        expect((got[t] as Sample).inBand).toBe(inBand);
      }
    }
  });

  it("stays within 0 and 100", () => {
    for (const mode of MODES) {
      expect(Math.max(...trace(mode, 3, () => true).map((x) => x.strength))).toBe(100);
      expect(Math.min(...trace(mode, 3, () => false).map((x) => x.strength))).toBe(0);
    }
  });

  it("counts nothing in the 3 s warm-up", () => {
    for (const mode of MODES) {
      const s = trace(mode, 5, half);
      expect(s[FIRE_RULES.warmupTicks - 1]?.inBand).toBe(0);
      expect(s[1499]?.inBand).toBeLessThanOrEqual(FIRE_RULES.countedTicks);
    }
  });

  it("the wood catches from the time inside the marks only, and never goes back", () => {
    const f = createFlame("easy", 9);
    const v = FIRE_VALUES.easy;
    const middle = (v.lo + v.hi) / 2;
    let last = 0;
    for (let t = 0; t < 1500; t++) {
      // Well kept for 20 s, then left to die.
      f.step(t < 1200 && f.strength < middle);
      const want = f.inBand >= 858 ? 2 : f.inBand >= 462 ? 1 : 0;
      expect(f.caught).toBe(want);
      expect(f.caught).toBeGreaterThanOrEqual(last);
      last = f.caught;
    }
    expect(last).toBe(2);
    const idle = createFlame("easy", 9);
    for (let t = 0; t < 1500; t++) idle.step(false);
    expect(idle.caught).toBe(0);
  });
});

describe("#21 AC 14 and the draughts", () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i + 1);

  it("each draught falls inside its window, at the same time for the same seed", () => {
    for (const mode of MODES) {
      const v = FIRE_VALUES[mode];
      for (const seed of seeds) {
        const hits = draughtTicks(mode, seed);
        expect(hits).toEqual(draughtTicks(mode, seed));
        expect(hits).toHaveLength(v.draughts.length);
        hits.forEach((h, i) => {
          const w = v.draughts[i] as { from: number; to: number };
          expect(h).toBeGreaterThanOrEqual(w.from * 60);
          expect(h).toBeLessThanOrEqual(w.to * 60);
        });
      }
    }
  });

  it("the times differ from seed to seed", () => {
    expect(new Set(seeds.map((s) => draughtTicks("easy", s)[0])).size).toBeGreaterThan(20);
  });

  it("Easy's draught is Normal's middle one for a shared seed", () => {
    for (const seed of seeds) {
      expect(draughtTicks("easy", seed)).toEqual([draughtTicks("normal", seed)[1]]);
    }
  });

  it("the flame drops at the time draughtTicks names", () => {
    for (const mode of MODES) {
      const got = drops(trace(mode, 11, half));
      draughtTicks(mode, 11).forEach((h, i) => {
        expect(Math.abs((got[i] as number) - h)).toBeLessThanOrEqual(1);
      });
    }
  });
});

describe("#21 AC 21: a draught is shown for its full warning time before the flame drops", () => {
  it("the sign is there for exactly warnTicks ticks before each drop", () => {
    for (const mode of MODES) {
      const v = FIRE_VALUES[mode];
      for (let seed = 1; seed <= 10; seed++) {
        const s = trace(mode, seed, half);
        const hits = drops(s);
        expect(hits).toHaveLength(v.draughts.length);
        let from = 0;
        for (const h of hits) {
          const before = s.slice(from, h);
          const shown = before.filter((x) => x.draught !== undefined);
          expect(shown).toHaveLength(v.warnTicks);
          // one unbroken sign that lasts up to the drop
          const first = before.findIndex((x) => x.draught !== undefined);
          expect(before.slice(first, first + v.warnTicks)).toEqual(shown);
          expect(before.length - (first + v.warnTicks)).toBeLessThanOrEqual(1);
          let last = -1;
          for (const x of shown) {
            expect(x.draught?.total).toBe(v.warnTicks);
            expect(x.draught?.shown).toBeGreaterThan(last);
            last = x.draught?.shown ?? last;
          }
          from = h + 1;
        }
      }
    }
  });
});
