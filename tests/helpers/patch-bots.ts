// Bots for the patch round (#165): they read only what a player sees (the lit spot, the cycle).
import { createPatchRound, type PatchRound } from "../../src/minigames/patch/round";
import { PATCH_VALUES, type Material, type PatchValues } from "../../src/minigames/patch/values";
import type { GameMode } from "../../src/minigames/types";

export const PATCH_MODES: readonly GameMode[] = ["easy", "normal"];
export const MATERIALS: readonly Material[] = ["tarp", "sack"];
export const CASES: readonly [GameMode, Material][] = PATCH_MODES.flatMap((mode) =>
  MATERIALS.map((material): [GameMode, Material] => [mode, material]),
);
export const values = (mode: GameMode, material: Material): PatchValues =>
  PATCH_VALUES[mode][material];

export function stepTo(round: PatchRound, tick: number): void {
  while (round.tick < tick && !round.done) round.step();
}

/** Steps until a spot is lit and its cycle is at `phase`. */
export function stepToPhase(round: PatchRound, phase: number): void {
  for (let i = 0; i < 10_000; i++) {
    if (round.lit !== undefined && round.phase === phase) return;
    round.step();
  }
  throw new Error("no lit spot at phase " + phase);
}

/** The first phase of the flat part. */
export const flatFrom = (v: PatchValues): number => v.cycleTicks - v.flatTicks;

/** Strikes the first `clean` nails while flat and the others while billowing. */
export function playNails(mode: GameMode, material: Material, clean: number): PatchRound {
  const round = createPatchRound(mode, material);
  const v = values(mode, material);
  for (let nail = 0; nail < 6; nail++) {
    stepToPhase(round, nail < clean ? flatFrom(v) + 2 : 30);
    round.press();
  }
  for (let i = 0; i < 1000 && !round.done; i++) round.step();
  return round;
}

/**
 * Aims at the middle of the flat part of the first cycle of each nail and misses by errors[nail]
 * ticks. One press per nail; a nail whose press was ignored times out.
 */
export function playWithErrors(
  mode: GameMode,
  material: Material,
  errors: readonly number[],
): PatchRound {
  const round = createPatchRound(mode, material);
  const v = values(mode, material);
  const middle = v.cycleTicks - Math.ceil(v.flatTicks / 2);
  let seen: number | undefined;
  let pressAt = -1;
  round.step();
  for (let i = 0; i < 20_000 && !round.done; i++) {
    if (round.lit !== undefined && round.lit !== seen) {
      seen = round.lit;
      pressAt = round.tick - round.phase + middle + (errors[seen] ?? 0);
    }
    if (round.tick === pressAt) round.press();
    round.step();
  }
  return round;
}

export const cleanCount = (round: PatchRound): number =>
  round.nails.filter((n) => n === "clean").length;
