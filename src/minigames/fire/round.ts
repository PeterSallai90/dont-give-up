// One fire round (#21): the presses drive the breath, the breath drives the flame. Pure logic.
import type { Band } from "../../story/bands";
import type { RoundGame } from "../round/round-clock";
import type { GameMode } from "../types";
import { createBlow, type Blow } from "./blow";
import { bandOf, createFlame, type Flame } from "./flame";
import { FIRE_RULES } from "./values";

export interface FireRound extends RoundGame {
  /** The mode of the round; the picture puts the marks by it. */
  readonly mode: GameMode;
  readonly flame: Flame;
  readonly blow: Blow;
  /** The band of the time inside the marks so far; the result once done. */
  readonly band: Band;
}

export function createFireRound(mode: GameMode, seed: number): FireRound {
  const flame = createFlame(mode, seed);
  const blow = createBlow();
  const length = FIRE_RULES.warmupTicks + FIRE_RULES.countedTicks;
  return {
    mode,
    flame,
    blow,
    get band() {
      return bandOf(flame.inBand);
    },
    get done() {
      return flame.tick >= length;
    },
    press: () => blow.press(),
    release: () => blow.release(),
    pause: () => blow.pause(),
    step() {
      if (flame.tick < length) flame.step(blow.step());
    },
  };
}
