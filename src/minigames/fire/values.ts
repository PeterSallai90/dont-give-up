// The starting values of the fire round (#21). Time in the rules is whole ticks of 1/60 s.
import type { GameMode } from "../types";

export interface FireValues {
  /** The two marks, both inclusive. */
  readonly lo: number;
  readonly hi: number;
  /** Flame strength per second while blowing and while resting. */
  readonly rise: number;
  readonly fall: number;
  /** The window of each draught in seconds, and which of the seed's three numbers places it. */
  readonly draughts: readonly {
    readonly from: number;
    readonly to: number;
    readonly roll: 0 | 1 | 2;
  }[];
  readonly drop: number;
  readonly warnTicks: number;
}

export const FIRE_VALUES: Readonly<Record<GameMode, FireValues>> = {
  easy: {
    lo: 35,
    hi: 75,
    rise: 20,
    fall: 14,
    draughts: [{ from: 12, to: 16, roll: 1 }],
    drop: 14,
    warnTicks: 90,
  },
  normal: {
    lo: 45,
    hi: 70,
    rise: 28,
    fall: 20,
    draughts: [
      { from: 6, to: 10, roll: 0 },
      { from: 12, to: 16, roll: 1 },
      { from: 18, to: 22, roll: 2 },
    ],
    drop: 20,
    warnTicks: 60,
  },
};

export const FIRE_RULES = {
  startFlame: 20,
  /** Time constant in seconds to reach the rise or fall speed. */
  smoothing: 0.25,
  warmupTicks: 180,
  countedTicks: 1320,
  fairTicks: 462,
  goodTicks: 858,
  longPressTicks: 30,
  breathTicks: 72,
  startDelayTicks: 9,
  waitDelayTicks: 30,
} as const;
