// Blowing to flame strength, draughts and score (#21). Pure logic.
import type { Band } from "../../story/bands";
import { seeded } from "../round/random";
import type { GameMode } from "../types";
import { FIRE_RULES, FIRE_VALUES } from "./values";

export interface Flame {
  step(blowing: boolean): void;
  readonly tick: number;
  readonly strength: number;
  /** Counted ticks inside the marks. */
  readonly inBand: number;
  /** How far the wood has caught; it never goes back. */
  readonly caught: 0 | 1 | 2;
  /** The draught sign, while it shows: ticks shown of the ticks of warning. */
  readonly draught: { readonly shown: number; readonly total: number } | undefined;
}

const TICKS_PER_SECOND = 60;

/** The tick at which each draught of the round hits. Three numbers are always rolled. */
export function draughtTicks(mode: GameMode, seed: number): readonly number[] {
  const random = seeded(seed);
  const rolls = [random(), random(), random()] as const;
  return FIRE_VALUES[mode].draughts.map(({ from, to, roll }) =>
    Math.round((from + rolls[roll] * (to - from)) * TICKS_PER_SECOND),
  );
}

export function bandOf(inBandTicks: number): Band {
  if (inBandTicks >= FIRE_RULES.goodTicks) return "good";
  return inBandTicks >= FIRE_RULES.fairTicks ? "fair" : "poor";
}

export function createFlame(mode: GameMode, seed: number): Flame {
  const v = FIRE_VALUES[mode];
  const hits = draughtTicks(mode, seed);
  const k = 1 - Math.exp(-(1 / TICKS_PER_SECOND) / FIRE_RULES.smoothing);
  const end = FIRE_RULES.warmupTicks + FIRE_RULES.countedTicks;
  let tick = 0;
  let speed = 0;
  let strength: number = FIRE_RULES.startFlame;
  let inBand = 0;

  return {
    get tick() {
      return tick;
    },
    get strength() {
      return strength;
    },
    get inBand() {
      return inBand;
    },
    get caught() {
      if (inBand >= FIRE_RULES.goodTicks) return 2;
      return inBand >= FIRE_RULES.fairTicks ? 1 : 0;
    },
    get draught() {
      for (const hit of hits) {
        const shown = tick - (hit - v.warnTicks);
        if (shown > 0 && shown <= v.warnTicks) return { shown, total: v.warnTicks };
      }
      return undefined;
    },
    step(blowing) {
      speed += ((blowing ? v.rise : -v.fall) - speed) * k;
      strength = Math.min(100, Math.max(0, strength + speed / TICKS_PER_SECOND));
      if (hits.includes(tick)) strength = Math.max(0, strength - v.drop);
      const counted = tick >= FIRE_RULES.warmupTicks && tick < end;
      if (counted && strength >= v.lo && strength <= v.hi) inBand++;
      tick++;
    },
  };
}
