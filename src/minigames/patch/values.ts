// The numbers of the patch round (#165). Starting values, tuned at the preview. Time is in ticks of
// 1/60 s, as in the fire round.
import type { GameMode, MinigameInput } from "../types";

/** What hangs over the hole: the cart tarp, or an old sack over a mat of boughs and moss. */
export type Material = "tarp" | "sack";

export interface PatchValues {
  /** One billow and the flat part after it. */
  readonly cycleTicks: number;
  /** The flat part at the end of the cycle. */
  readonly flatTicks: number;
}

/** The sack over the mat is springy: it lifts more often and lies flat for a shorter time. */
const SACK_FACTOR = 0.85;

function materials(tarp: PatchValues): Readonly<Record<Material, PatchValues>> {
  return {
    tarp,
    sack: {
      cycleTicks: Math.round(tarp.cycleTicks * SACK_FACTOR),
      flatTicks: Math.round(tarp.flatTicks * SACK_FACTOR),
    },
  };
}

export const PATCH_VALUES: Readonly<Record<GameMode, Readonly<Record<Material, PatchValues>>>> = {
  easy: materials({ cycleTicks: 108, flatTicks: 36 }),
  normal: materials({ cycleTicks: 90, flatTicks: 21 }),
};

export const PATCH_RULES = {
  nails: 6,
  /** Cycles that end with the lit nail not struck before it counts as bent. */
  missedCycles: 4,
  /** Presses this soon after a strike are ignored (0.25 s). */
  lockTicks: 15,
  /** Clean nails needed for the bands. */
  fairClean: 3,
  goodClean: 5,
} as const;

/** The sack only when the story says the trunk is not home; a missing or odd value is the tarp. */
export function materialOf(params: MinigameInput["params"]): Material {
  return params["trunk"] === false ? "sack" : "tarp";
}
