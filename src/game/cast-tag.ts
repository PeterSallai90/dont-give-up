import type { StoryLine } from "../story/advance";
import { sceneOf } from "./scene-tag";

// The `# cast: <entry> ...` tag (#106): who is in the picture. Pure logic, no Pixi. The ids are
// also the picture file names; the story check (tools/story-cast-check.ts) reads them from here.

export type Figure = "mira" | "lili" | "dani" | "dog";

/** Every known entry (also the file name) and the figures it shows. The single source of ids. */
export const CAST_FIGURES = {
  mira: ["mira"],
  lili: ["lili"],
  dani: ["dani"],
  dog: ["dog"],
  family_huddle: ["mira", "lili", "dani"],
  family_walk: ["mira", "lili", "dani"],
  mira_basket: ["mira"],
  lili_reading: ["lili"],
  lili_tag: ["lili"],
  dog_sleep: ["dog"],
} as const satisfies Record<string, readonly Figure[]>;

export type CastId = keyof typeof CAST_FIGURES;
/** Entries in tag order; [] is "nobody". */
export type Cast = readonly CastId[];

export function isCastId(id: string): id is CastId {
  return Object.prototype.hasOwnProperty.call(CAST_FIGURES, id);
}

const CAST = /^cast\s*:(.*)$/;

/** The cast of the last cast tag of a line, unknown entries skipped; undefined without one. */
export function castOf(tags: readonly string[]): Cast | undefined {
  let found: Cast | undefined;
  for (const tag of tags) {
    const m = CAST.exec(tag.trim());
    if (m) found = (m[1] as string).split(/\s+/).filter(isCastId);
  }
  return found;
}

/**
 * casts[i] is the cast in effect on lines[i]: its own cast tag, else [] when the line has a scene
 * tag, else the carry (default []). end is the carry into the next step.
 */
export function castsForLines(
  lines: readonly StoryLine[],
  carry: Cast = [],
): { casts: Cast[]; end: Cast } {
  let cast = carry;
  const casts: Cast[] = [];
  for (const line of lines) {
    const own = castOf(line.tags);
    if (own) cast = own;
    else if (sceneOf(line.tags) !== undefined) cast = [];
    casts.push(cast);
  }
  return { casts, end: cast };
}
