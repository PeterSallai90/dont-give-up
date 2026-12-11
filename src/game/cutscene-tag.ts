import type { StoryLine } from "../story/advance";
import type { StoryFlow } from "./story-view";

/** The step type of the story flow (the intro never reads the runner itself). */
export type FlowStep = Awaited<ReturnType<StoryFlow["next"]>>;
type Step = FlowStep;

/** The cutscene the intro player knows (#19). */
export const INTRO_CUTSCENE = "intro_crash";
/** Line n of the intro knot is beat n. */
export const INTRO_BEATS = 5;

const CUTSCENE = /^cutscene\s*:\s*(\S+)$/;
/** The scene shown from line 5 on: the intro ends on the cart (AC 5). */
const OPENING_SCENE = "cart_camp";
const END_SCENE = "scene: " + OPENING_SCENE;

/** The id of the first "cutscene: <id>" tag, or undefined. */
export function cutsceneOf(tags: readonly string[]): string | undefined {
  for (const tag of tags) {
    const m = CUTSCENE.exec(tag.trim());
    if (m) return m[1];
  }
  return undefined;
}

const shownIndexes = (lines: readonly StoryLine[]): number[] =>
  lines.flatMap((l, i) => (l.text === "" ? [] : [i]));

/**
 * The first five shown lines when the first shown line carries the intro tag. Undefined (no
 * cutscene, the text plays as normal story) for a missing or unknown tag or fewer than five lines.
 */
export function introLines(step: Step): readonly string[] | undefined {
  const shown = shownIndexes(step.lines);
  const first = shown[0];
  if (first === undefined || shown.length < INTRO_BEATS) return undefined;
  if (cutsceneOf(step.lines[first]?.tags ?? []) !== INTRO_CUTSCENE) return undefined;
  return shown.slice(0, INTRO_BEATS).map((i) => step.lines[i]?.text ?? "");
}

/**
 * P0-1: a step with choices and no minigame at the saved scene cart_camp. Picture 5 stays for it
 * (D44). A story test pins that no other choice stop of the story has this shape.
 */
export function isOpeningChoice(step: Step, scene: string | undefined): boolean {
  return step.choices.length > 0 && step.minigame === undefined && scene === OPENING_SCENE;
}

/**
 * The step the story view gets after the intro: shown line 5 (with the cart_camp scene as its last
 * tag, the exception of AC 5) and everything after it. The given step is not changed.
 */
export function afterIntro(step: Step): Step {
  const at = shownIndexes(step.lines)[INTRO_BEATS - 1];
  if (at === undefined) return step;
  const five = step.lines[at] as StoryLine;
  return {
    ...step,
    lines: [{ ...five, tags: [...five.tags, END_SCENE] }, ...step.lines.slice(at + 1)],
  };
}
