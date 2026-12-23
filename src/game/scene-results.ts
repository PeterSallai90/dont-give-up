// The minigame results a picture shows (#89). Read from the story's variables at every step through
// the runner, never saved and never kept: ink stays the only copy of story state. #166 adds the
// fire result here and its part to the variant key (scene-variant.ts).

import { BANDS, type Band } from "../story/bands";

/** Minigame results a picture shows. A field exists only when its band is valid. */
export interface SceneResults {
  readonly patch?: Band;
}

const isBand = (value: unknown): value is Band => (BANDS as readonly unknown[]).includes(value);

/** undefined when no picture has a result to show: `mg_patch` is "", unknown or missing. */
export function sceneResults(read: (name: string) => unknown): SceneResults | undefined {
  const patch = read("mg_patch");
  return isBand(patch) ? { patch } : undefined;
}
