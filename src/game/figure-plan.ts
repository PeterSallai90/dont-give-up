import { CAST_FIGURES, isCastId, type CastId } from "./cast-tag";
import type { ShownCast } from "./cast-look";
import type { Look } from "./character-look";
import { PLACEMENTS, type Placement } from "./figure-placement";

// Which pictures to draw for a cast in a scene (#107, docs/adr/0009-cast-figures.md). Pure logic.

/** One picture to draw: the cast entry it stands for, its file, the look and the place. */
export interface FigureSpec {
  entry: CastId;
  file: CastId;
  look: Look;
  place: Placement;
}

/**
 * The standing figures of the characters of a pose. Patch has none: without a file or a placement
 * he is skipped.
 */
export function standIns(entry: CastId): readonly CastId[] {
  return CAST_FIGURES[entry].filter((f): f is Exclude<typeof f, "dog"> => f !== "dog");
}

/**
 * The figures of a cast, in paint order: the lower feet last, then tag order. An entry without a
 * file or without a placement in this scene gives its stand-ins; a stand-in without file or
 * placement is skipped, and so is Patch. No message in either case.
 */
export function figurePlan(
  scene: string | undefined,
  shown: ShownCast | undefined,
  files: ReadonlySet<CastId>,
): FigureSpec[] {
  const places = scene === undefined ? undefined : PLACEMENTS[scene];
  if (!places || !shown) return [];
  const out: FigureSpec[] = [];
  const used = new Set<CastId>();
  const add = (entry: CastId, file: CastId): boolean => {
    const place = places[file];
    if (!files.has(file) || !place || used.has(file)) return false;
    used.add(file);
    out.push({ entry, file, look: shown.look, place });
    return true;
  };
  for (const entry of shown.cast) {
    if (!isCastId(entry)) continue;
    if (add(entry, entry)) continue;
    for (const stand of standIns(entry)) add(stand, stand);
  }
  // Array.prototype.sort is stable: the same feet line keeps the tag order.
  return out.sort((a, b) => a.place.y - b.place.y);
}
