import { describe, expect, it } from "vitest";
import { LANGS, mod, READING, type Lang } from "./helpers/intro-api";

// Issue #19 AC 2: the numbers fixed by the issue and the Narrative section.
// Expected to fail until src/game/intro-timing.ts exists.

interface TimingApi {
  READING_MS: Record<Lang, readonly number[]>;
  TRANSITION_MS: Record<string, number>;
  LATE_STILL_MS: number;
  MAX_TICK_MS: number;
  introTotalMs(lang: Lang): number;
}
const api = (): Promise<TimingApi> =>
  mod<TimingApi>("src/game/intro-timing.ts", [
    "READING_MS",
    "TRANSITION_MS",
    "LATE_STILL_MS",
    "MAX_TICK_MS",
    "introTotalMs",
  ]);

describe("AC 2: the intro timeline numbers", () => {
  it("reading times: en 8, 8, 7, 9.5, 9 s and hu 8, 8.5, 7, 9.5, 8.5 s", async () => {
    const { READING_MS } = await api();
    expect(READING_MS.en).toEqual(READING.en);
    expect(READING_MS.hu).toEqual(READING.hu);
  });

  it("transitions: opening 0.5, 0.3, 0.9, 0.4, 0.8 and the last fade 0.5 s", async () => {
    const { TRANSITION_MS } = await api();
    expect(TRANSITION_MS).toMatchObject({
      opening: 500,
      to2: 300,
      to3: 900,
      to4: 400,
      to5: 800,
      out: 500,
    });
  });

  it("no transition is longer than 0.9 s", async () => {
    const { TRANSITION_MS } = await api();
    const to = ["to2", "to3", "to4", "to5"].map((k) => TRANSITION_MS[k] as number);
    expect(Math.max(...to)).toBeLessThanOrEqual(900);
  });

  for (const lang of LANGS) {
    it(`${lang}: the timeline sums to reading time plus 3.4 s of transitions, at most 45 s`, async () => {
      const { introTotalMs } = await api();
      const reading = READING[lang].reduce((a, b) => a + b, 0);
      expect(reading).toBe(41_500);
      expect(introTotalMs(lang)).toBe(reading + 3400);
      expect(introTotalMs(lang)).toBeLessThanOrEqual(45_000);
    });
  }

  it("a late still fades in over 0.3 s and one tick never counts more than 250 ms", async () => {
    const m = await api();
    expect(m.LATE_STILL_MS).toBe(300);
    expect(m.MAX_TICK_MS).toBe(250);
  });
});
