// The clock of a timed round (#21): fixed steps of 1/60 s, the start and the pause. Pure logic;
// the time is passed in, in ms.

/** A round that nobody presses starts by itself after this. */
export const AUTO_START_MS = 5000;

export interface RoundGame {
  press(): void;
  release(): void;
  pause(): void;
  step(): void;
  readonly done: boolean;
}

export type RoundPhase = "waiting" | "running" | "paused" | "done";

export interface RoundClock {
  readonly phase: RoundPhase;
  /** Runs every tick that is due. */
  advance(now: number): void;
  press(now: number): void;
  release(now: number): void;
  setPaused(paused: boolean, now: number): void;
}

export function createRoundClock(
  game: RoundGame,
  now: number,
  options: { startPressPlays: boolean },
): RoundClock {
  let phase: RoundPhase = "waiting";
  let waitingSince = now;
  let startedAt = now;
  let ticks = 0;

  function start(at: number): void {
    phase = "running";
    startedAt = at;
    ticks = 0;
  }

  function advance(at: number): void {
    if (phase === "waiting" && at - waitingSince >= AUTO_START_MS) {
      start(waitingSince + AUTO_START_MS);
    }
    if (phase !== "running") return;
    // The small addition keeps a time that is exactly on a tick from rounding down.
    const due = Math.floor(((at - startedAt) * 60) / 1000 + 1e-6);
    while (ticks < due && !game.done) {
      game.step();
      ticks++;
    }
    if (game.done) phase = "done";
  }

  return {
    get phase() {
      return phase;
    },
    advance,
    press(at) {
      advance(at);
      if (phase === "waiting") {
        start(at);
        if (options.startPressPlays) game.press();
      } else if (phase === "running") game.press();
    },
    release(at) {
      advance(at);
      if (phase === "running") game.release();
    },
    setPaused(paused, at) {
      advance(at);
      if (phase === "done") return;
      if (paused && phase !== "paused") {
        phase = "paused";
        game.pause();
      } else if (!paused && phase === "paused") {
        phase = "waiting";
        waitingSince = at;
      }
    },
  };
}
