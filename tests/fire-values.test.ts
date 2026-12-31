import { describe, expect, it } from "vitest";
import { bandOf } from "../src/minigames/fire/flame";
import { FIRE_RULES, FIRE_VALUES } from "../src/minigames/fire/values";

const { easy, normal } = FIRE_VALUES;

describe("#21 AC 19: Easy is never harder than Normal (on the constants)", () => {
  it("Easy's band contains Normal's band", () => {
    expect(easy.lo).toBeLessThanOrEqual(normal.lo);
    expect(easy.hi).toBeGreaterThanOrEqual(normal.hi);
  });
  it("Easy rises and falls no faster", () => {
    expect(easy.rise).toBeLessThanOrEqual(normal.rise);
    expect(easy.fall).toBeLessThanOrEqual(normal.fall);
  });
  it("Easy has no more draughts, no stronger draught and no shorter warning", () => {
    expect(easy.draughts.length).toBeLessThanOrEqual(normal.draughts.length);
    expect(easy.drop).toBeLessThanOrEqual(normal.drop);
    expect(easy.warnTicks).toBeGreaterThanOrEqual(normal.warnTicks);
  });
  it("in both modes the rise per second is under twice the fall", () => {
    for (const v of [easy, normal]) {
      expect(v.rise).toBeGreaterThan(0);
      expect(v.fall).toBeGreaterThan(0);
      expect(v.rise).toBeLessThan(2 * v.fall);
    }
  });
  it("the way-choosing time and the breath wait are one value for both modes", () => {
    expect(FIRE_RULES.longPressTicks).toBe(30);
    expect(FIRE_RULES.breathTicks).toBe(72);
  });
});

describe("#21: the fixed values of the round, in ticks of 1/60 s", () => {
  it("3 s warm-up, 22 s that count, a start after 0.15 s, the waiting press after 0.5 s", () => {
    expect(FIRE_RULES).toMatchObject({
      warmupTicks: 180,
      countedTicks: 1320,
      startDelayTicks: 9,
      waitDelayTicks: 30,
    });
  });
  it("every draught window lies inside the round, after the warm-up, in order", () => {
    for (const v of [easy, normal]) {
      let last = FIRE_RULES.warmupTicks / 60;
      for (const d of v.draughts) {
        expect(d.from).toBeGreaterThanOrEqual(last);
        expect(d.to).toBeGreaterThan(d.from);
        expect(d.from * 60 - v.warnTicks).toBeGreaterThanOrEqual(0);
        last = d.to;
      }
      expect(last).toBeLessThanOrEqual(25);
    }
  });
});

describe("#21 AC 15: the score bands, boundaries exact", () => {
  it("fair from 7.7 s (share 0.35), good from 14.3 s (share 0.65) of the 22 s", () => {
    expect(FIRE_RULES.fairTicks).toBe(462);
    expect(FIRE_RULES.goodTicks).toBe(858);
    expect(FIRE_RULES.fairTicks / FIRE_RULES.countedTicks).toBeCloseTo(0.35, 12);
    expect(FIRE_RULES.goodTicks / FIRE_RULES.countedTicks).toBeCloseTo(0.65, 12);
  });
  it.each([
    [0, "poor"],
    [461, "poor"],
    [462, "fair"],
    [857, "fair"],
    [858, "good"],
    [1320, "good"],
  ])("%i ticks inside the marks is %s", (ticks, band) => {
    expect(bandOf(ticks)).toBe(band);
  });
});
