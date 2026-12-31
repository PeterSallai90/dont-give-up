// One patch round (#165): a press settles the lit nail, clean while the material lies flat. Pure
// logic: no DOM, no timer, no random numbers. The start and the pause are round-clock.ts's, with
// startPressPlays false, so neither the starting press nor the one that ends a pause strikes.
import type { Band } from "../../story/bands";
import type { RoundGame } from "../round/round-clock";
import type { GameMode } from "../types";
import { PATCH_RULES, PATCH_VALUES, type Material } from "./values";

export type Nail = "clean" | "bent";

export interface Strike {
  /** The spot struck, 0 to 5. */
  readonly nail: number;
  readonly clean: boolean;
  /** Ticks since the press. */
  readonly ago: number;
}

export interface PatchRound extends RoundGame {
  readonly mode: GameMode;
  readonly material: Material;
  /** Since the round started. */
  readonly tick: number;
  /** Ticks in this cycle, 0 to cycleTicks - 1; 0 is the start of the billow. */
  readonly phase: number;
  readonly flat: boolean;
  /**
   * The lit spot, 0 to 5; undefined between two nails and at tick 0: before the start no spot is
   * lit, spot 0 lights with the first tick.
   */
  readonly lit: number | undefined;
  /** The settled nails, in order. */
  readonly nails: readonly Nail[];
  /**
   * The last press that struck a nail. It stays set, with a growing `ago`, until the next strike;
   * a nail that times out is no strike. The picture decides how long it shows one.
   */
  readonly strike: Strike | undefined;
  /** The band of the clean nails so far; the result once done. */
  readonly band: Band;
}

export function patchBand(clean: number): Band {
  if (clean >= PATCH_RULES.goodClean) return "good";
  return clean >= PATCH_RULES.fairClean ? "fair" : "poor";
}

export function createPatchRound(mode: GameMode, material: Material): PatchRound {
  const { cycleTicks, flatTicks } = PATCH_VALUES[mode][material];
  const nails: Nail[] = [];
  let tick = 0;
  let phase = 0;
  /** The spot after the settled ones is waiting for its press. */
  let open = true;
  /** Cycles that ended with the open nail not struck. */
  let missed = 0;
  let struck: { nail: number; clean: boolean; at: number } | undefined;
  /** The cycle of the last nail has ended. */
  let lastCycleOver = false;
  let done = false;

  const isFlat = (): boolean => phase >= cycleTicks - flatTicks;
  const locked = (): boolean => struck !== undefined && tick - struck.at < PATCH_RULES.lockTicks;
  const lit = (): number | undefined =>
    tick > 0 && open && nails.length < PATCH_RULES.nails ? nails.length : undefined;

  function endCycle(): void {
    if (open && nails.length < PATCH_RULES.nails) {
      missed++;
      if (missed < PATCH_RULES.missedCycles) return;
      nails.push("bent");
    }
    // The next spot lights at once; after the last nail there is none.
    open = true;
    missed = 0;
    if (nails.length === PATCH_RULES.nails) lastCycleOver = true;
  }

  return {
    mode,
    material,
    get tick() {
      return tick;
    },
    get phase() {
      return phase;
    },
    get flat() {
      return isFlat();
    },
    get lit() {
      return lit();
    },
    get nails() {
      return nails;
    },
    get strike() {
      return struck && { nail: struck.nail, clean: struck.clean, ago: tick - struck.at };
    },
    get band() {
      return patchBand(nails.filter((nail) => nail === "clean").length);
    },
    get done() {
      return done;
    },
    press() {
      const spot = lit();
      if (done || spot === undefined || locked()) return;
      const clean = isFlat();
      nails.push(clean ? "clean" : "bent");
      struck = { nail: spot, clean, at: tick };
      open = false;
    },
    // A nail is settled by the press alone; the ticks stand still in a pause.
    release() {},
    pause() {},
    step() {
      if (done) return;
      tick++;
      phase = (phase + 1) % cycleTicks;
      if (phase === 0) endCycle();
      // The last hit is always seen.
      done = lastCycleOver && !locked();
    },
  };
}
