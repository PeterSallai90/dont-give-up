import type { MinigameModule } from "./types";

/**
 * A module that is loaded when a round starts, not before (#21). A load that fails rejects the
 * round, so D26 applies. A pause that arrives while loading is kept and passed on.
 */
export function lazyModule(load: () => Promise<MinigameModule>): MinigameModule {
  let paused: boolean | undefined;
  let current: MinigameModule | undefined;
  return {
    play(input, mode, ready, host) {
      // Only what is said about this round counts; the session says it after play returns.
      paused = undefined;
      current = undefined;
      return load().then((module) => {
        host.signal.throwIfAborted();
        current = module;
        const result = module.play(input, mode, ready, host);
        if (paused !== undefined) module.setPaused?.(paused);
        return result;
      });
    },
    setPaused(value) {
      paused = value;
      current?.setPaused?.(value);
    },
  };
}
