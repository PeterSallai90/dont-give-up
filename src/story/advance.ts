import type { Story } from "inkjs";
import { parseMinigameTag } from "./minigame-tag";

export interface StoryLine {
  text: string;
  tags: string[];
  /** Only when the runner was given lineVars: their values right after ink made this line. */
  vars?: Readonly<Record<string, unknown>>;
}

export type Stop =
  { kind: "trigger"; id: string } | { kind: "choices" } | { kind: "end" } | { kind: "limit" };

/** parseMinigameTag reported a malformed minigame tag. */
export class MinigameTagError extends Error {}

/**
 * Reads one line without inkjs look-ahead. Continue() runs on past the end of a line to look
 * for glue and keeps that evaluated content when it prints no text, so a band branch could be
 * decided before the band is written.
 */
export function readLine(story: Story): StoryLine {
  story.state.didSafeExit = false;
  story.state.ResetOutput();
  do {
    story.ContinueSingleStep();
  } while (!story.state.outputStreamEndsInNewline && story.canContinue);
  if (story.hasError) throw new Error(story.currentErrors?.join("; ") ?? "ink runtime error");
  return { text: (story.currentText ?? "").trim(), tags: [...(story.currentTags ?? [])] };
}

function readVars(story: Story, names: readonly string[]): Record<string, unknown> {
  const vars: Record<string, unknown> = {};
  for (const name of names) vars[name] = story.variablesState.$(name);
  return vars;
}

/** Reads lines until the first trigger line, a choice point, the end, or maxLines lines. */
export function advance(
  story: Story,
  maxLines: number = Infinity,
  lineVars: readonly string[] = [],
): { lines: StoryLine[]; stop: Stop } {
  const lines: StoryLine[] = [];
  let read = 0;
  while (story.canContinue) {
    if (read >= maxLines) return { lines, stop: { kind: "limit" } };
    read++;
    const { text, tags } = readLine(story);
    if (text || tags.length > 0) {
      const line: StoryLine = { text, tags };
      // Read now, before ink goes on: a later line of the same step can change the variables.
      if (lineVars.length > 0) line.vars = readVars(story, lineVars);
      lines.push(line);
    }
    const tag = parseMinigameTag(tags);
    if (tag.kind === "error") throw new MinigameTagError(tag.message);
    if (tag.kind === "trigger") return { lines, stop: { kind: "trigger", id: tag.id } };
  }
  return { lines, stop: { kind: story.currentChoices.length > 0 ? "choices" : "end" } };
}
