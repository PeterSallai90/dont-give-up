import type { StoryLine } from "../story/advance";

const SCENE = /^scene\s*:\s*(\S+)$/;

/** The id of the last "scene: <id>" tag on one line, or undefined. */
export function sceneOf(tags: readonly string[]): string | undefined {
  let found: string | undefined;
  for (const tag of tags) {
    const m = SCENE.exec(tag.trim());
    if (m) found = m[1];
  }
  return found;
}

export interface ShownLine {
  text: string;
  tags: readonly string[];
  scene: string | undefined;
}

/**
 * The shown (non-empty) lines of a step, each with the scene in effect at that line: its own tag,
 * else a tag from an earlier line, else the carry. `end` is the scene of the choice, trigger and
 * end screen (the same value the save header gets, see lastScene).
 */
export function scenesForShownLines(
  lines: readonly StoryLine[],
  carry: string | undefined,
): { shown: ShownLine[]; end: string | undefined } {
  let scene = carry;
  const shown: ShownLine[] = [];
  for (const line of lines) {
    scene = sceneOf(line.tags) ?? scene;
    if (line.text !== "") shown.push({ text: line.text, tags: line.tags, scene });
  }
  return { shown, end: scene };
}

/** The id of the last "scene: <id>" tag in the lines, or undefined. */
export function lastScene(lines: readonly StoryLine[]): string | undefined {
  let found: string | undefined;
  for (const line of lines) {
    for (const tag of line.tags) {
      const m = SCENE.exec(tag.trim());
      if (m) found = m[1];
    }
  }
  return found;
}
