import type { StoryLine } from "../story/advance";
import { castOf, type Cast, type CastId } from "./cast-tag";
import { characterLook, type Look } from "./character-look";
import { sceneOf } from "./scene-tag";

// The look of the cast at a line (#107, docs/adr/0009-cast-figures.md). Pure logic, no Pixi. The
// look is read from the values the runner reports with the tagged line and then held, so a later
// line of the same step cannot change it, and Patch joining never changes the family.

/** The ink variables the runner reports with every line. */
export const LOOK_VARS = ["warmth", "hope", "trust"] as const;

export interface ShownCast {
  readonly cast: Cast;
  readonly look: Look;
}

export interface HeldCast extends ShownCast {
  readonly scene: string | undefined;
}

/** The cast and look to show; null when nobody stands in the picture (#108: also what is saved). */
export function shownCast(held: HeldCast | undefined): ShownCast | null {
  return held && held.cast.length > 0 ? { cast: held.cast, look: held.look } : null;
}

/** What a game starts with: nobody in the picture. A save without figures gives it too. */
export const NO_CAST: HeldCast = Object.freeze({ cast: [], look: "worn", scene: undefined });

/** The look of the values on a line; a line without values gives the look of the start values. */
export function lineLook(line: StoryLine): Look {
  return characterLook(line.vars?.["warmth"], line.vars?.["hope"], line.vars?.["trust"]);
}

const PATCH: readonly CastId[] = ["dog", "dog_sleep"];

/** A tag keeps the held look when a family entry stays in the same scene (ADR 0009 point 3). */
function keepsLook(before: HeldCast, cast: Cast, scene: string | undefined): boolean {
  if (scene !== before.scene) return false;
  return cast.some((id) => !PATCH.includes(id) && before.cast.includes(id));
}

/**
 * held[i] belongs to lines[i], text-less lines included; end is the carry into the next step. The
 * cast follows castsForLines; the look is read on a line with its own cast tag unless a family
 * entry stays in the same scene; a line without a cast tag keeps the held look.
 */
export function heldForLines(
  lines: readonly StoryLine[],
  carry: HeldCast,
): { held: HeldCast[]; end: HeldCast } {
  let now = carry;
  const held: HeldCast[] = [];
  for (const line of lines) {
    const own = castOf(line.tags);
    const scene = sceneOf(line.tags) ?? now.scene;
    if (own) {
      const look = keepsLook(now, own, scene) ? now.look : lineLook(line);
      now = { cast: own, look, scene };
    } else if (sceneOf(line.tags) !== undefined) {
      now = { cast: [], look: now.look, scene };
    }
    held.push(now);
  }
  return { held, end: now };
}
