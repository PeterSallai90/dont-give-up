import type { FrameClock } from "../game/intro-session";

/**
 * The requestAnimationFrame clock of the intro (#19): not the Pixi ticker, which the scene fades
 * stop.
 */
export function createFrameClock(): FrameClock {
  let generation = 0;
  let handle: number | undefined;
  return {
    start(tick) {
      const mine = ++generation;
      let last: number | undefined;
      const frame = (time: number): void => {
        if (mine !== generation) return;
        const dt = last === undefined ? 0 : time - last;
        last = time;
        tick(dt);
        if (mine === generation) handle = requestAnimationFrame(frame);
      };
      handle = requestAnimationFrame(frame);
    },
    stop() {
      generation++;
      if (handle !== undefined) cancelAnimationFrame(handle);
      handle = undefined;
    },
  };
}
