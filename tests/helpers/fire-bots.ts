// Input scripts and bot players for the fire round (#21). Time is in ticks of 1/60 s; a press or
// release given before a step belongs to that tick.
import { createFireRound, type FireRound } from "../../src/minigames/fire/round";
import { seeded } from "../../src/minigames/round/random";
import type { GameMode } from "../../src/minigames/types";

export const MODES: readonly GameMode[] = ["easy", "normal"];
export const RANK = { poor: 0, fair: 1, good: 2 } as const;
/** A safety stop, well above the 1500 ticks of a round. */
const LIMIT = 4000;

export interface Press {
  readonly at: number;
  readonly length: number;
}

/** Plays a fixed list of presses (sorted, not overlapping) to the end of the round. */
export function playScript(mode: GameMode, seed: number, presses: readonly Press[]): FireRound {
  const round = createFireRound(mode, seed);
  let i = 0;
  let upAt = -1;
  for (let t = 0; !round.done && t < LIMIT; t++) {
    if (t === upAt) {
      round.release();
      upAt = -1;
    }
    const p = presses[i];
    if (p && p.at === t) {
      round.press();
      upAt = t + p.length;
      i++;
    }
    round.step();
  }
  return round;
}

/**
 * Presses at `rate` a second from tick `start`, `length` ticks each; `jitter` (0.3 = up to 30 %)
 * makes gaps and lengths uneven. A press stays under 30 ticks and ends before the next one.
 */
export function taps(
  rate: number,
  length: number,
  jitter: number,
  seed: number,
  start = 0,
): Press[] {
  const u = seeded(seed * 7919 + 13);
  const vary = (x: number): number => x * (1 + jitter * (2 * u() - 1));
  const out: Press[] = [];
  let at = start;
  let t = Math.round(at);
  while (t < 1500) {
    at += vary(60 / rate);
    const next = Math.round(at);
    const len = Math.max(1, Math.min(29, next - t - 1, Math.round(vary(length))));
    out.push({ at: t, length: len });
    t = next;
  }
  return out;
}

export type Player = "holder" | "waiting tapper" | "hasty tapper";
export const PLAYERS: readonly Player[] = ["holder", "waiting tapper", "hasty tapper"];

/**
 * The named players of AC 20. Each aims at the middle of the band +-5 (a new aim after each change
 * of mind), with a hysteresis of 3, and acts `delaySeconds` after it changed its mind. The holder
 * presses and releases; a tapper taps to start and to stop. The waiting tapper holds a start back
 * while Mira catches her breath; the hasty one taps at once and, when ignored, again one reaction
 * time later.
 */
export function playBot(
  mode: GameMode,
  seed: number,
  player: Player,
  delaySeconds: number,
  values: { lo: number; hi: number },
): FireRound {
  const round = createFireRound(mode, seed);
  const u = seeded(seed * 31 + 5);
  const delay = Math.round(delaySeconds * 60);
  const middle = (values.lo + values.hi) / 2;
  let aim = middle + 5 * (2 * u() - 1);
  let want = false;
  let on = false;
  let due: number | undefined;
  let upAt = -1;
  for (let t = 0; !round.done && t < LIMIT; t++) {
    if (t === upAt) {
      round.release();
      upAt = -1;
    }
    const s = round.flame.strength;
    if (want ? s > aim + 3 : s < aim - 3) {
      want = !want;
      aim = middle + 5 * (2 * u() - 1);
      due = want === on ? undefined : t + delay;
    }
    if (due !== undefined && t >= due) {
      if (player === "holder") {
        if (want) round.press();
        else round.release();
        on = want;
        due = undefined;
      } else if (upAt < 0) {
        const ignored = !on && round.blow.breath === "catch";
        if (!(ignored && player === "waiting tapper")) {
          round.press();
          upAt = t + 5;
          if (ignored) due = t + delay;
          else {
            on = !on;
            due = undefined;
          }
        }
      }
    }
    round.step();
  }
  return round;
}
