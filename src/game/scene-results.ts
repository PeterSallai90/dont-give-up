// The minigame results a picture shows (#89, #166). Read from the story's variables at every step
// through the runner, never saved and never kept: ink stays the only copy of story state. Their
// part of the variant key is in scene-variant.ts.

import { BANDS, type Band } from "../story/bands";

/** Minigame results a picture shows. A field exists only when its band is valid. */
export interface SceneResults {
  readonly patch?: Band;
  readonly fire?: Band;
}

const isBand = (value: unknown): value is Band => (BANDS as readonly unknown[]).includes(value);

/** undefined when no picture has a result to show: each variable is "", unknown or missing. */
export function sceneResults(read: (name: string) => unknown): SceneResults | undefined {
  const patch = read("mg_patch");
  const fire = read("mg_fire");
  if (!isBand(patch) && !isBand(fire)) return undefined;
  return { ...(isBand(patch) ? { patch } : {}), ...(isBand(fire) ? { fire } : {}) };
}

/** True when both show the same pictures; missing and empty are the same. */
export const sameResults = (a?: SceneResults, b?: SceneResults): boolean =>
  a?.patch === b?.patch && a?.fire === b?.fire;
