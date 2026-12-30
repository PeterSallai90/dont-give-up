import { describe, expect, it } from "vitest";
import { MODES, playScript, taps, type Press } from "./helpers/fire-bots";

// #21 AC 17. The grid is a part of the plan's (fewer press lengths and first presses), with every
// case at 20 seeds or more, so that the long simulations stay short.
const LENGTHS = [1, 12, 29];
const SEEDS = 20;

function worst(
  label: string,
  seeds: number,
  presses: (seed: number) => Press[],
  found: string[],
): void {
  for (const mode of MODES) {
    for (let seed = 1; seed <= seeds; seed++) {
      const round = playScript(mode, seed, presses(seed));
      if (round.band !== "poor") {
        found.push(`${label} ${mode} seed ${seed}: ${round.band}`);
        return;
      }
    }
  }
}

/** A first press of `first` ticks (hold way), then short presses. */
const afterLong = (
  first: number,
  rate: number,
  length: number,
  jitter: number,
  seed: number,
): Press[] => [
  { at: 0, length: first },
  ...taps(rate, length, jitter, seed, first + Math.round(60 / rate)),
];

describe("#21 AC 17: fast tapping is poor", () => {
  it.each([1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 7, 10])("tap way at %d presses a second", (rate) => {
    const found: string[] = [];
    for (const length of LENGTHS) {
      for (const jitter of [0, 0.3]) {
        worst(`${length} ticks +-${jitter}`, SEEDS, (s) => taps(rate, length, jitter, s), found);
      }
    }
    expect(found).toEqual([]);
  });

  it.each([0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 7, 10])(
    "hold way: short presses at %d a second after a long first press",
    (rate) => {
      const found: string[] = [];
      for (const length of LENGTHS) {
        for (const jitter of [0, 0.3]) {
          for (const first of [30, 90, 300]) {
            worst(
              `${length} ticks +-${jitter} after ${first}`,
              SEEDS,
              (s) => afterLong(first, rate, length, jitter, s),
              found,
            );
          }
        }
      }
      expect(found).toEqual([]);
    },
  );

  it.each([
    [1.5, 29],
    [2, 24],
    [2.5, 21],
    [3, 19],
  ])("%d presses a second of %i ticks, 300 seeds, both ways", (rate, length) => {
    const found: string[] = [];
    worst("tap way", 300, (s) => taps(rate, length, 0, s), found);
    worst("hold way", 300, (s) => afterLong(30 + (s % 271), rate, length, 0, s), found);
    expect(found).toEqual([]);
  });
});
