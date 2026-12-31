import { afterIntro, introLines, isOpeningChoice, type FlowStep } from "./cutscene-tag";
import type { StoryFlow } from "./story-view";

/** Plays the intro for the five lines; resolves when it is over (played, skipped or dropped). */
export type PlayIntro = (lines: readonly string[]) => Promise<void>;

/** The owner of picture 5 (src/game/opening-still.ts) as the flow sees it. */
export interface OpeningHook {
  /** A game restored at P0-1 shows picture 5 without an intro. */
  restore(): void;
  /** P0-1 is answered: picture 5 fades out. Never waited for. */
  leave(): void;
}

function hook(name: string, call: () => void): void {
  try {
    call();
  } catch (e) {
    console.error("the opening still failed to " + name + ", the story goes on", e);
  }
}

/**
 * Puts the intro between the save flow and the story view (#19). Only the first next() of a fresh
 * game can play it: the real flow runs first (the autosave is written before the intro is shown),
 * then the view gets the step from line 5 on. If the intro cannot start, the error is logged and
 * the full step comes back as plain story.
 *
 * Picture 5 stays until P0-1 is answered (D44). The first step ends at P0-1, so the next next()
 * that resolves is the answer: leave() is called just before it returns that step. A game resumed
 * at P0-1 calls restore() at once and leaves the same way. Any other resumed step gets the flow
 * as it is.
 */
export function introFlow(
  flow: StoryFlow,
  resumed: FlowStep | undefined,
  play: PlayIntro,
  opening: OpeningHook,
): StoryFlow {
  let first = resumed === undefined;
  /** P0-1 is open and the picture is up: the next step that resolves is the answer. */
  let atChoice = false;
  if (resumed !== undefined) {
    if (!isOpeningChoice(resumed, flow.scene)) return flow;
    atChoice = true;
    hook("restore", () => opening.restore());
  }
  return {
    get scene() {
      return flow.scene;
    },
    get held() {
      return flow.held;
    },
    get band() {
      return flow.band;
    },
    get results() {
      return flow.results;
    },
    get trunk() {
      return flow.trunk;
    },
    choose: (index) => flow.choose(index),
    accept: (band) => flow.accept(band),
    async next() {
      const isFirst = first;
      first = false;
      const step = await flow.next();
      if (atChoice) {
        atChoice = false;
        hook("leave", () => opening.leave());
        return step;
      }
      if (!isFirst) return step;
      const lines = introLines(step);
      if (lines === undefined) return step;
      try {
        await play(lines);
      } catch (e) {
        console.error("the intro failed, the story goes on as text", e);
        return step;
      }
      atChoice = true;
      return afterIntro(step);
    },
  };
}
