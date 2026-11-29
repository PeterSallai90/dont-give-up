import type { MinigameId, MinigameModule, MinigameRegistry } from "./types";

export interface MutableMinigameRegistry extends MinigameRegistry {
  register(id: MinigameId, module: MinigameModule): void;
  /** Answers for every id without its own module (the dev stub only). */
  setFallback(module: MinigameModule): void;
}

export function createRegistry(): MutableMinigameRegistry {
  const modules = new Map<MinigameId, MinigameModule>();
  let fallback: MinigameModule | undefined;
  return {
    get: (id) => modules.get(id) ?? fallback,
    register(id, module) {
      modules.set(id, module);
    },
    setFallback(module) {
      fallback = module;
    },
  };
}
