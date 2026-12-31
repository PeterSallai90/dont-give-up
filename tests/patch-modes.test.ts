import { describe, expect, it } from "vitest";
import { PATCH_VALUES } from "../src/minigames/patch/values";
import { seeded } from "../src/minigames/round/random";
import { BANDS } from "../src/story/bands";
import { CASES, MATERIALS, cleanCount, playNails, playWithErrors } from "./helpers/patch-bots";

describe("#165 AC 8: Easy is not harder than Normal", () => {
  it.each(MATERIALS)(
    "%s: cycle, flat window and flat share are not smaller in Easy",
    (material) => {
      const easy = PATCH_VALUES.easy[material];
      const normal = PATCH_VALUES.normal[material];
      expect(easy.cycleTicks).toBeGreaterThanOrEqual(normal.cycleTicks);
      expect(easy.flatTicks).toBeGreaterThanOrEqual(normal.flatTicks);
      expect(easy.flatTicks / easy.cycleTicks).toBeGreaterThanOrEqual(
        normal.flatTicks / normal.cycleTicks,
      );
    },
  );
  it.each(MATERIALS)(
    "%s: with the same timing errors Easy never has fewer clean nails",
    (material) => {
      const half = Math.floor(PATCH_VALUES.normal[material].cycleTicks / 2);
      const u = seeded(165);
      let cleanInNormal = 0;
      for (let n = 0; n < 1000; n++) {
        // Small errors (both near the window) and errors up to half a cycle.
        const spread = n % 2 === 0 ? 16 : half;
        const errors = Array.from({ length: 6 }, () => Math.round((u() * 2 - 1) * spread));
        const easy = playWithErrors("easy", material, errors);
        const normal = playWithErrors("normal", material, errors);
        expect(cleanCount(easy), errors.join(",")).toBeGreaterThanOrEqual(cleanCount(normal));
        cleanInNormal += cleanCount(normal);
      }
      expect(cleanInNormal, "the bot does hit nails").toBeGreaterThan(1000);
    },
  );
});

describe("#165 AC 9: fixed bots reach each band in both modes and materials", () => {
  it.each(CASES)("%s %s", (mode, material) => {
    expect([2, 4, 6].map((clean) => playNails(mode, material, clean).band)).toEqual([...BANDS]);
  });
  it.each(CASES)("%s %s: aiming without error is good", (mode, material) => {
    const round = playWithErrors(mode, material, [0, 0, 0, 0, 0, 0]);
    expect(round.done).toBe(true);
    expect(cleanCount(round)).toBe(6);
  });
});
