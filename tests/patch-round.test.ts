import { describe, expect, it } from "vitest";
import { createPatchRound, patchBand } from "../src/minigames/patch/round";
import { PATCH_RULES, PATCH_VALUES } from "../src/minigames/patch/values";
import { AUTO_START_MS, createRoundClock } from "../src/minigames/round/round-clock";
import { CASES, flatFrom, playNails, stepTo, stepToPhase, values } from "./helpers/patch-bots";

const TICK = 1000 / 60;
/** A time in the middle of tick n of a clock started at `start`. */
const during = (start: number, n: number): number => start + n * TICK + TICK / 2;

describe("#165: the constants of the round (technical plan, section 2)", () => {
  it("cycle and flat window in ticks of 1/60 s", () => {
    expect(PATCH_VALUES).toEqual({
      easy: { tarp: { cycleTicks: 108, flatTicks: 36 }, sack: { cycleTicks: 92, flatTicks: 31 } },
      normal: { tarp: { cycleTicks: 90, flatTicks: 21 }, sack: { cycleTicks: 77, flatTicks: 18 } },
    });
  });
  it("six nails, four missed cycles, 0.25 s lock, the band limits", () => {
    expect(PATCH_RULES).toEqual({
      nails: 6,
      missedCycles: 4,
      lockTicks: 15,
      fairClean: 3,
      goodClean: 5,
    });
  });
});

describe("#165 AC 2: 6 or 5 clean nails good, 4 or 3 fair, 2 or fewer poor", () => {
  it.each([
    [0, "poor"],
    [1, "poor"],
    [2, "poor"],
    [3, "fair"],
    [4, "fair"],
    [5, "good"],
    [6, "good"],
  ] as const)("%d clean nails: %s", (clean, band) => {
    expect(patchBand(clean)).toBe(band);
    for (const [mode, material] of CASES) {
      const round = playNails(mode, material, clean);
      expect(round.done, mode + " " + material).toBe(true);
      expect(round.nails.filter((n) => n === "clean")).toHaveLength(clean);
      expect(round.nails).toHaveLength(6);
      expect(round.band, mode + " " + material).toBe(band);
    }
  });
});

describe("#165 AC 3: the round starts by the first press or after 5 s, with the billow", () => {
  it.each(CASES)("%s %s: the starting press strikes nothing", (mode, material) => {
    const round = createPatchRound(mode, material);
    const clock = createRoundClock(round, 0, { startPressPlays: false });
    clock.press(2000);
    expect(clock.phase).toBe("running");
    expect(round.nails).toEqual([]);
    expect(round.strike).toBeUndefined();
    expect(round.tick).toBe(0);
    clock.advance(during(2000, 1));
    expect(round.lit).toBe(0);
    expect(round.phase).toBe(1);
    expect(round.flat).toBe(false);
  });
  it.each(CASES)("%s %s: by itself after 5 s, and nothing times out before", (mode, material) => {
    const round = createPatchRound(mode, material);
    const clock = createRoundClock(round, 0, { startPressPlays: false });
    clock.advance(AUTO_START_MS - 1);
    expect(clock.phase).toBe("waiting");
    expect(round.tick).toBe(0);
    expect(round.nails).toEqual([]);
    // The first cycle begins with the billow: from its first tick to the last one before flat.
    const lastBillow = flatFrom(values(mode, material)) - 1;
    for (const tick of [1, lastBillow]) {
      clock.advance(during(AUTO_START_MS, tick));
      expect(clock.phase).toBe("running");
      expect(round.tick).toBe(tick);
      expect(round.phase).toBe(tick);
      expect(round.lit).toBe(0);
      expect(round.flat, "tick " + tick).toBe(false);
      expect(round.nails).toEqual([]);
    }
  });
  it.each(CASES)("%s %s: a round knows its mode and material", (mode, material) => {
    const round = createPatchRound(mode, material);
    expect([round.mode, round.material, round.done]).toEqual([mode, material, false]);
  });
});

describe("#165 AC 4: a press while flat is clean, while billowing bent", () => {
  it.each(CASES)("%s %s: flat is the last part of the cycle", (mode, material) => {
    const v = values(mode, material);
    const round = createPatchRound(mode, material);
    for (let tick = 1; tick <= v.cycleTicks; tick++) {
      round.step();
      expect(round.phase).toBe(tick % v.cycleTicks);
      expect(round.flat, "phase " + round.phase).toBe(round.phase >= flatFrom(v));
    }
  });
  it.each(CASES)("%s %s: both edges of the window with an injected clock", (mode, material) => {
    const v = values(mode, material);
    const cases = [
      [flatFrom(v) - 1, "bent"],
      [flatFrom(v), "clean"],
      [v.cycleTicks - 1, "clean"],
      [v.cycleTicks, "bent"],
    ] as const;
    for (const [tick, nail] of cases) {
      const round = createPatchRound(mode, material);
      const clock = createRoundClock(round, 0, { startPressPlays: false });
      clock.press(1000);
      clock.press(during(1000, tick));
      expect(round.nails, "press at tick " + tick).toEqual([nail]);
      expect(round.strike).toEqual({ nail: 0, clean: nail === "clean", ago: 0 });
      expect(round.lit).toBeUndefined();
    }
  });
  it("release and holding do nothing more: one press, one nail", () => {
    const v = values("easy", "tarp");
    const round = createPatchRound("easy", "tarp");
    stepToPhase(round, flatFrom(v));
    round.press();
    stepTo(round, round.tick + 3 * v.cycleTicks);
    round.release();
    expect(round.nails).toEqual(["clean"]);
  });
});

describe("#165 AC 5: the next spot lights when the cycle ends; presses in between are ignored", () => {
  it.each(CASES)("%s %s", (mode, material) => {
    const v = values(mode, material);
    const round = createPatchRound(mode, material);
    stepToPhase(round, flatFrom(v));
    round.press();
    while (round.tick < v.cycleTicks - 1) {
      round.step();
      expect(round.lit).toBeUndefined();
      round.press();
      expect(round.nails).toEqual(["clean"]);
    }
    round.step();
    expect(round.lit).toBe(1);
    expect(round.phase).toBe(0);
    // No press is carried over.
    stepTo(round, v.cycleTicks + 20);
    expect(round.nails).toEqual(["clean"]);
  });
  it.each(CASES)(
    "%s %s: ignored for 0.25 s after a strike, counted at 15 ticks",
    (mode, material) => {
      const v = values(mode, material);
      const round = createPatchRound(mode, material);
      stepToPhase(round, v.cycleTicks - 1);
      round.press();
      const struck = round.tick;
      stepTo(round, struck + 1);
      expect(round.lit).toBe(1);
      round.press();
      stepTo(round, struck + 14);
      round.press();
      expect(round.nails).toEqual(["clean"]);
      stepTo(round, struck + 15);
      round.press();
      expect(round.nails).toEqual(["clean", "bent"]);
    },
  );
  it.each(CASES)("%s %s: six fast taps in one flat window give one nail", (mode, material) => {
    const round = createPatchRound(mode, material);
    stepToPhase(round, flatFrom(values(mode, material)));
    for (let i = 0; i < 6; i++) {
      round.press();
      round.step();
    }
    expect(round.nails).toEqual(["clean"]);
  });
});

describe("#165 AC 6: with no input each nail is bent after 4 flat windows and the result is poor", () => {
  it.each(CASES)("%s %s", (mode, material) => {
    const v = values(mode, material);
    const one = 4 * v.cycleTicks;
    const round = createPatchRound(mode, material);
    stepTo(round, one - 1);
    expect(round.nails).toEqual([]);
    expect(round.lit).toBe(0);
    round.step();
    expect(round.nails).toEqual(["bent"]);
    expect(round.lit).toBe(1);
    expect(round.phase).toBe(0);
    stepTo(round, 6 * one - 1);
    expect(round.done).toBe(false);
    round.step();
    expect(round.done).toBe(true);
    expect(round.nails).toEqual(Array(6).fill("bent"));
    expect(round.band).toBe("poor");
  });
  it("a struck nail starts the count of missed cycles anew for the next one", () => {
    const v = values("normal", "tarp");
    const round = createPatchRound("normal", "tarp");
    stepTo(round, 3 * v.cycleTicks + flatFrom(v));
    round.press();
    expect(round.nails).toEqual(["clean"]);
    stepTo(round, 8 * v.cycleTicks - 1);
    expect(round.nails).toEqual(["clean"]);
    round.step();
    expect(round.nails).toEqual(["clean", "bent"]);
  });
});

describe("#165 AC 6: steady tapping every 0.7 s or less is poor", () => {
  it.each(CASES)("%s %s: intervals 0.03 to 0.70 s at several offsets", (mode, material) => {
    for (let interval = 30; interval <= 700; interval += 10) {
      for (const offset of [0, 17, 101, 333, 650]) {
        const round = createPatchRound(mode, material);
        const clock = createRoundClock(round, 0, { startPressPlays: false });
        for (let at = offset; clock.phase !== "done" && at < 120_000; at += interval) {
          clock.press(at);
          clock.release(at);
        }
        const where = interval + " ms, offset " + offset;
        expect(clock.phase, where).toBe("done");
        expect(
          round.nails.filter((n) => n === "clean"),
          where,
        ).toEqual([]);
        expect(round.band, where).toBe("poor");
      }
    }
  });
});

describe("#165: the round ends so that the last hit is seen", () => {
  it.each(CASES)(
    "%s %s: every nail at the first chance ends with the sixth cycle",
    (mode, material) => {
      const v = values(mode, material);
      const round = createPatchRound(mode, material);
      for (let nail = 0; nail < 6; nail++) {
        stepToPhase(round, flatFrom(v));
        expect(round.lit).toBe(nail);
        round.press();
      }
      stepTo(round, 6 * v.cycleTicks - 1);
      expect(round.done).toBe(false);
      round.step();
      expect(round.done).toBe(true);
      expect(round.band).toBe("good");
    },
  );
  it("a sixth strike at the very end of its cycle waits 15 ticks", () => {
    const v = values("easy", "tarp");
    const round = createPatchRound("easy", "tarp");
    for (let nail = 0; nail < 5; nail++) {
      stepToPhase(round, flatFrom(v));
      round.press();
    }
    stepToPhase(round, v.cycleTicks - 1);
    round.press();
    const struck = round.tick;
    stepTo(round, struck + 14);
    expect(round.done).toBe(false);
    round.step();
    expect(round.done).toBe(true);
  });
});

describe("#165 AC 10: a pause stops the cycle, which goes on from the same point", () => {
  const v = values("normal", "tarp");
  it.each([
    ["in the billow", 20, false],
    ["while flat", flatFrom(v) + 3, false],
    ["after a strike", flatFrom(v) + 3, true],
  ] as const)("%s", (_name, tick, strike) => {
    const round = createPatchRound("normal", "tarp");
    const clock = createRoundClock(round, 0, { startPressPlays: false });
    clock.press(0);
    if (strike) clock.press(during(0, tick));
    else clock.advance(during(0, tick));
    const seen = (): unknown => [
      round.tick,
      round.phase,
      round.flat,
      round.lit,
      round.nails.length,
    ];
    const before = seen();
    clock.setPaused(true, during(0, tick));
    clock.press(5000);
    clock.advance(60_000);
    expect(seen()).toEqual(before);
    clock.setPaused(false, 60_000);
    clock.press(61_000);
    expect(seen(), "the press that ends the pause strikes nothing").toEqual(before);
    clock.advance(during(61_000, 5));
    expect(round.tick).toBe(tick + 5);
    expect(round.phase).toBe(tick + 5);
  });
});
