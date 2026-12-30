import { describe, expect, it } from "vitest";
import { FIRE_VALUES } from "../src/minigames/fire/values";
import { PLAYERS, RANK, playBot } from "./helpers/fire-bots";

describe("#21 AC 20: the same player is never worse off in Easy than in Normal (300 seeds)", () => {
  for (const player of PLAYERS) {
    it.each([0.25, 0.45, 0.8, 1.1])(`${player} reacting in %d s`, (delay) => {
      const found: string[] = [];
      for (let seed = 1; seed <= 300; seed++) {
        const easy = playBot("easy", seed, player, delay, FIRE_VALUES.easy).band;
        const normal = playBot("normal", seed, player, delay, FIRE_VALUES.normal).band;
        if (RANK[easy] < RANK[normal]) found.push(`seed ${seed}: ${easy} under ${normal}`);
      }
      expect(found).toEqual([]);
    });
  }
});
