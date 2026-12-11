import { afterIntro, introLines, type FlowStep } from "./cutscene-tag";
import type { StoryFlow } from "./story-view";

/** Plays the intro for the five lines; resolves when it is over (played, skipped or dropped). */
export type PlayIntro = (lines: readonly string[]) => Promise<void>;

/**
 * Puts the intro between the save flow and the story view (#19). Only the first next() of a fresh
 * game can play it: the real flow runs first (the autosave is written before the intro is shown),
 * then the view gets the step from line 5 on. A resumed game (a step is given) gets the flow as it
 * is. If the intro cannot start, the error is logged and the full step comes back as plain story.
 */
export function introFlow(
  flow: StoryFlow,
  resumed: FlowStep | undefined,
  play: PlayIntro,
): StoryFlow {
  if (resumed !== undefined) return flow;
  let first = true;
  return {
    get scene() {
      return flow.scene;
    },
    choose: (index) => flow.choose(index),
    accept: (band) => flow.accept(band),
    async next() {
      const isFirst = first;
      first = false;
      const step = await flow.next();
      if (!isFirst) return step;
      const lines = introLines(step);
      if (lines === undefined) return step;
      try {
        await play(lines);
      } catch (e) {
        console.error("the intro failed, the story goes on as text", e);
        return step;
      }
      return afterIntro(step);
    },
  };
}
