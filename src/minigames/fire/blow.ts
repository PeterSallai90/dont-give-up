// Presses to "is she blowing" (#21): the two ways to blow and catching her breath. Pure logic.
import { FIRE_RULES } from "./values";

export type BlowWay = "tap" | "hold";
export type Breath = "rest" | "draw" | "blow" | "catch";

export interface Blow {
  press(): void;
  release(): void;
  /** Blowing off, the press dropped, no wait and no run left. */
  pause(): void;
  /** Is this tick a blowing tick? Then the tick is over. */
  step(): boolean;
  /** Chosen by the first press; undefined until then. */
  readonly way: BlowWay | undefined;
  /** The state of the tick that comes next. */
  readonly breath: Breath;
}

const { longPressTicks, breathTicks, startDelayTicks, waitDelayTicks } = FIRE_RULES;

export function createBlow(): Blow {
  let tick = 0;
  let way: BlowWay | undefined;
  /** The tick of the press that is down. */
  let downAt: number | undefined;
  /** She blows from this tick on; undefined when nothing makes her blow. */
  let startAt: number | undefined;
  /** The press that is down is the hold way's waiting one. */
  let waiting = false;
  /** Tap way: the tick of the last stop. */
  let stoppedAt: number | undefined;
  /** Hold way: the short presses of the run, and the tick of the last release. */
  let run = 0;
  let releasedAt: number | undefined;

  const catching = (): boolean => stoppedAt !== undefined && tick - stoppedAt < breathTicks;
  const soon = (): boolean => releasedAt !== undefined && tick - releasedAt < breathTicks;

  return {
    get way() {
      return way;
    },
    get breath() {
      if (startAt !== undefined) {
        if (tick >= startAt) return "blow";
        return waiting ? "catch" : "draw";
      }
      return way === "tap" && catching() ? "catch" : "rest";
    },
    press() {
      if (downAt !== undefined) return;
      downAt = tick;
      if (way === "tap") {
        if (startAt !== undefined) {
          startAt = undefined;
          stoppedAt = tick;
        } else if (!catching()) {
          startAt = tick + startDelayTicks;
        }
        return;
      }
      // A run goes on only when this press starts soon after the release before.
      if (!soon()) run = 0;
      waiting = way === "hold" && run >= 2;
      startAt = tick + (waiting ? waitDelayTicks : startDelayTicks);
    },
    release() {
      if (downAt === undefined) return;
      const short = tick - downAt < longPressTicks;
      downAt = undefined;
      way ??= short ? "tap" : "hold";
      if (way === "tap") return;
      run = short ? run + 1 : 0;
      releasedAt = tick;
      startAt = undefined;
      waiting = false;
    },
    pause() {
      downAt = undefined;
      startAt = undefined;
      stoppedAt = undefined;
      releasedAt = undefined;
      waiting = false;
      run = 0;
    },
    step() {
      if (way === undefined && downAt !== undefined && tick - downAt >= longPressTicks) {
        way = "hold";
      }
      const blowing = startAt !== undefined && tick >= startAt;
      tick++;
      return blowing;
    },
  };
}
