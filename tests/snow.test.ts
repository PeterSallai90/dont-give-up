import { describe, expect, it } from "vitest";
import { BLEAK_SET } from "../tools/art/palette";
import { frameOf, loadSnow, loadValues, seeded } from "./helpers/snow-api";

// Issue #100 AC 5 and AC 6.4: the flake model and the look limits, behaviourally. Plan, section 1C:
// SnowField({ rand }) with step(dtMs, w, h, limit), flakes, fadeOut(dtMs), over; snowLimit(frame).
const VIEWPORTS: [number, number][] = [
  [360, 640],
  [640, 360],
  [1280, 720],
];

function hex(c: number | string): string {
  return typeof c === "number"
    ? "#" + c.toString(16).padStart(6, "0").toUpperCase()
    : c.toUpperCase();
}
function luma(h: string): number {
  const n = parseInt(h.slice(1), 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

describe("AC 5: the named look limits", () => {
  it("the beat 5 limit is lower than the beats 1 to 4 limit, both positive integers", async () => {
    const v = await loadValues();
    expect(Number.isInteger(v.SNOW_MAX_FLAKES)).toBe(true);
    expect(Number.isInteger(v.SNOW_BEAT5_MAX)).toBe(true);
    expect(v.SNOW_BEAT5_MAX).toBeGreaterThan(0);
    expect(v.SNOW_BEAT5_MAX).toBeLessThan(v.SNOW_MAX_FLAKES);
  });

  it("the flake colour is a light tone of the bleak set (ADR 0007 point 7)", async () => {
    const v = await loadValues();
    const c = hex(v.SNOW_COLOUR);
    expect(Object.values(BLEAK_SET).map((x) => x.toUpperCase())).toContain(c);
    expect(luma(c)).toBeGreaterThan(0.7);
  });

  it("the maximum size is small and the fade-out takes at most 0.5 s", async () => {
    const v = await loadValues();
    expect(v.SNOW_MAX_SIZE_PX).toBeGreaterThan(0);
    expect(v.SNOW_MAX_SIZE_PX).toBeLessThanOrEqual(8);
    expect(v.SNOW_OUT_MS).toBeGreaterThan(0);
    expect(v.SNOW_OUT_MS).toBeLessThanOrEqual(500);
  });
});

describe("AC 5: calm and limited over a long simulated run", () => {
  it.each(VIEWPORTS)(
    "10 minutes at %i x %i: count, size and alpha never leave their limits",
    async (w, h) => {
      const { SnowField } = await loadSnow();
      const v = await loadValues();
      const rand = seeded(w * 1000 + h);
      const field = new SnowField({ rand: seeded(42) });
      let t = 0;
      let step = 0;
      let maxSeen = 0;
      let minSize = Infinity;
      let maxSize = 0;
      let minAlpha = Infinity;
      let maxAlpha = -Infinity;
      let allFinite = true;
      let firstBad = -1;
      while (t < 10 * 60 * 1000) {
        // even frames, uneven frames and now and then a long hitch
        const roll = rand();
        const dt = roll < 0.6 ? 16.7 : roll < 0.98 ? 1 + rand() * 120 : 1000 + rand() * 4000;
        field.step(dt, w, h, v.SNOW_MAX_FLAKES);
        t += dt;
        step++;
        const count = field.flakes.length;
        maxSeen = Math.max(maxSeen, count);
        let bad = count > v.SNOW_MAX_FLAKES;
        for (const f of field.flakes) {
          minSize = Math.min(minSize, f.size);
          maxSize = Math.max(maxSize, f.size);
          minAlpha = Math.min(minAlpha, f.alpha);
          maxAlpha = Math.max(maxAlpha, f.alpha);
          const finite = Number.isFinite(f.x) && Number.isFinite(f.y);
          allFinite = allFinite && finite;
          bad ||= !finite || f.size <= 0 || f.size > v.SNOW_MAX_SIZE_PX;
          bad ||= f.alpha <= 0 || f.alpha >= 1;
        }
        if (bad && firstBad < 0) firstBad = step;
      }
      // one assertion set after the loop (fast); firstBad names the step of the first violation
      expect(firstBad, "step of the first violation").toBe(-1);
      expect(maxSeen).toBeGreaterThan(0);
      expect(maxSeen).toBeLessThanOrEqual(v.SNOW_MAX_FLAKES);
      expect(minSize).toBeGreaterThan(0);
      expect(maxSize).toBeLessThanOrEqual(v.SNOW_MAX_SIZE_PX);
      expect(minAlpha).toBeGreaterThan(0);
      expect(maxAlpha).toBeLessThan(1);
      expect(allFinite).toBe(true);
    },
  );

  it("a long hitch (one huge dt) is capped: no flake jumps across the screen", async () => {
    const { SnowField } = await loadSnow();
    const v = await loadValues();
    const f = new SnowField({ rand: seeded(5) });
    for (let i = 0; i < 600; i++) f.step(16.7, 360, 640, v.SNOW_MAX_FLAKES);
    const before = f.flakes.map((k) => k.y);
    f.step(60_000, 360, 640, v.SNOW_MAX_FLAKES);
    expect(f.flakes.length).toBeLessThanOrEqual(v.SNOW_MAX_FLAKES);
    // 250 ms is the cap of every tick of the intro (MAX_TICK_MS);
    // at calm speeds that is far less than the screen
    const moved = f.flakes.filter(
      (k, i) => before[i] !== undefined && k.y - (before[i] ?? 0) > 640,
    );
    expect(moved).toHaveLength(0);
  });

  it("the same seed gives the same snow", async () => {
    const { SnowField } = await loadSnow();
    const v = await loadValues();
    const run = (): string => {
      const f = new SnowField({ rand: seeded(9) });
      for (let i = 0; i < 400; i++) f.step(16.7, 360, 640, v.SNOW_MAX_FLAKES);
      return JSON.stringify(f.flakes);
    };
    expect(run()).toBe(run());
  });

  it("a smaller screen keeps the flakes on it (a flake that leaves a smaller screen wraps)", async () => {
    const { SnowField } = await loadSnow();
    const v = await loadValues();
    const f = new SnowField({ rand: seeded(3) });
    for (let i = 0; i < 1800; i++) f.step(16.7, 1280, 720, v.SNOW_MAX_FLAKES);
    f.step(16.7, 360, 640, v.SNOW_MAX_FLAKES);
    for (const k of f.flakes) {
      expect(k.x).toBeGreaterThanOrEqual(-v.SNOW_MAX_SIZE_PX);
      expect(k.x).toBeLessThanOrEqual(360 + v.SNOW_MAX_SIZE_PX);
      expect(k.y).toBeLessThanOrEqual(640 + v.SNOW_MAX_SIZE_PX);
    }
  });
});

describe("AC 6.4: it starts empty and fills from the top", () => {
  it("is empty before the first step", async () => {
    const { SnowField } = await loadSnow();
    expect(new SnowField({ rand: seeded(1) }).flakes).toHaveLength(0);
  });

  it.each(VIEWPORTS)(
    "%i x %i: the first flakes enter at the top, none hangs in the sky at the start",
    async (w, h) => {
      const { SnowField } = await loadSnow();
      const v = await loadValues();
      const f = new SnowField({ rand: seeded(11) });
      f.step(16.7, w, h, v.SNOW_MAX_FLAKES);
      expect(f.flakes.length).toBeLessThan(v.SNOW_MAX_FLAKES);
      for (const k of f.flakes) expect(k.y).toBeLessThan(h * 0.1);
    },
  );

  it("fills over time, never past the limit", async () => {
    const { SnowField } = await loadSnow();
    const v = await loadValues();
    const f = new SnowField({ rand: seeded(12) });
    const counts: number[] = [];
    for (let i = 0; i < 60 * 30; i++) {
      f.step(16.7, 360, 640, v.SNOW_MAX_FLAKES);
      if (i % 60 === 59) counts.push(f.flakes.length);
    }
    expect(counts[0] ?? 0).toBeLessThan(counts.at(-1) ?? 0);
    expect(Math.max(...counts)).toBeLessThanOrEqual(v.SNOW_MAX_FLAKES);
  });
});

describe("AC 6.4: the limit eases down over the 0.8 s dissolve", () => {
  it("snowLimit: the full limit in beats 1 to 4 (also across 3 to 4), the beat 5 limit in beat 5", async () => {
    const { snowLimit } = await loadSnow();
    const v = await loadValues();
    for (const beat of [1, 2, 3, 4] as const) {
      expect(snowLimit(frameOf(beat, beat, 0))).toBe(v.SNOW_MAX_FLAKES);
    }
    expect(snowLimit(frameOf(4, 3, 0.5))).toBe(v.SNOW_MAX_FLAKES);
    expect(snowLimit(frameOf(5, 5, 0))).toBe(v.SNOW_BEAT5_MAX);
  });

  it("snowLimit across 4 to 5: starts at the full limit, ends at the beat 5 limit, never rises", async () => {
    const { snowLimit } = await loadSnow();
    const v = await loadValues();
    expect(snowLimit(frameOf(5, 4, 0))).toBe(v.SNOW_MAX_FLAKES);
    expect(snowLimit(frameOf(5, 4, 1))).toBe(v.SNOW_BEAT5_MAX);
    let last = Infinity;
    for (let i = 0; i <= 20; i++) {
      const l = snowLimit(frameOf(5, 4, i / 20));
      expect(l).toBeLessThanOrEqual(last);
      expect(l).toBeGreaterThanOrEqual(v.SNOW_BEAT5_MAX);
      expect(l).toBeLessThanOrEqual(v.SNOW_MAX_FLAKES);
      last = l;
    }
    const mid = snowLimit(frameOf(5, 4, 0.5));
    expect(mid).toBeLessThan(v.SNOW_MAX_FLAKES);
    expect(mid).toBeGreaterThan(v.SNOW_BEAT5_MAX);
  });

  it("surplus flakes are not removed at once; after the dissolve the live count is at most the beat 5 limit", async () => {
    const { SnowField, snowLimit } = await loadSnow();
    const v = await loadValues();
    const f = new SnowField({ rand: seeded(21) });
    for (let i = 0; i < 60 * 40; i++) f.step(16.7, 360, 640, v.SNOW_MAX_FLAKES);
    const before = f.flakes.length;
    expect(before).toBeGreaterThan(v.SNOW_BEAT5_MAX);
    // 800 ms of dissolve in 16 ms steps
    f.step(16, 360, 640, snowLimit(frameOf(5, 4, 0)));
    expect(f.flakes.length).toBeGreaterThan(v.SNOW_BEAT5_MAX);
    for (let i = 1; i <= 50; i++) {
      f.step(16, 360, 640, snowLimit(frameOf(5, 4, i / 50)));
      expect(f.flakes.length).toBeLessThanOrEqual(v.SNOW_MAX_FLAKES);
    }
    for (let i = 0; i < 30; i++) f.step(16, 360, 640, snowLimit(frameOf(5, 5, 0)));
    expect(f.flakes.length).toBeLessThanOrEqual(v.SNOW_BEAT5_MAX);
  });

  it("flakes keep moving across the dissolve", async () => {
    const { SnowField, snowLimit } = await loadSnow();
    const v = await loadValues();
    const f = new SnowField({ rand: seeded(22) });
    for (let i = 0; i < 60 * 30; i++) f.step(16.7, 360, 640, v.SNOW_MAX_FLAKES);
    let last = JSON.stringify(f.flakes);
    for (let i = 0; i <= 50; i++) {
      f.step(16, 360, 640, snowLimit(frameOf(5, 4, i / 50)));
      const now = JSON.stringify(f.flakes);
      expect(now).not.toBe(last);
      last = now;
    }
  });
});

describe("AC 6.5 (model): fade out", () => {
  it("fadeOut ends the field within SNOW_OUT_MS and not before half of it", async () => {
    const { SnowField } = await loadSnow();
    const v = await loadValues();
    const f = new SnowField({ rand: seeded(31) });
    for (let i = 0; i < 60 * 20; i++) f.step(16.7, 360, 640, v.SNOW_MAX_FLAKES);
    expect(f.over).toBe(false);
    let t = 0;
    while (t < v.SNOW_OUT_MS / 2) {
      f.fadeOut(16);
      t += 16;
    }
    expect(f.over).toBe(false);
    while (t < v.SNOW_OUT_MS + 32) {
      f.fadeOut(16);
      t += 16;
    }
    expect(f.over).toBe(true);
  });
});
