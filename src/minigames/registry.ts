import type { MinigameId, MinigameModule, MinigameRegistry } from "./types";

export interface MutableMinigameRegistry extends MinigameRegistry {
  register(id: MinigameId, module: MinigameModule): void;
  /** Answers for every id without its own module (the dev stub only). */
  setFallback(module: MinigameModule): void;
  /** Answers for every id, before the real modules (the dev stub only). */
  setOverride(module: MinigameModule): void;
}

export function createRegistry(): MutableMinigameRegistry {
  const modules = new Map<MinigameId, MinigameModule>();
  let fallback: MinigameModule | undefined;
  let override: MinigameModule | undefined;
  return {
    get: (id) => override ?? modules.get(id) ?? fallback,
    register(id, module) {
      modules.set(id, module);
    },
    setFallback(module) {
      fallback = module;
    },
    setOverride(module) {
      override = module;
    },
  };
}
