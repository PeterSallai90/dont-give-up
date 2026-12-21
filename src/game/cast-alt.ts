import type { CastId } from "./cast-tag";
import type { StringKey } from "../i18n";

// The sentence of the picture description for the figures that are really drawn (#108). Pure
// logic. It matches the exact set of files, so it is always true for what is on screen; a set
// without a sentence gives undefined and only the place is read.

const TRIO = new Set<string>(["mira", "lili", "dani"]);
const TRIO_TAG = new Set<string>(["mira", "lili_tag", "dani"]);

const same = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((x) => b.has(x));

/** The key of the sentence for these figure files, or undefined when none is true. */
export function castAltKey(files: readonly CastId[] | readonly string[]): StringKey | undefined {
  const all = new Set<string>(files);
  const sitting = all.delete("dog");
  const sleeping = all.delete("dog_sleep");
  if (same(all, TRIO) || same(all, TRIO_TAG)) {
    return sitting ? "scene.cast.trio_patch" : "scene.cast.trio";
  }
  if (same(all, new Set(["family_walk"]))) {
    return sitting ? "scene.cast.walk_patch" : "scene.cast.walk";
  }
  if (same(all, new Set(["family_huddle"]))) {
    return sleeping ? "scene.cast.huddle_patch" : "scene.cast.huddle";
  }
  if (same(all, new Set(["lili"])) || same(all, new Set(["lili_reading"])))
    return "scene.cast.lili";
  if (same(all, new Set(["mira_basket"]))) return "scene.cast.mira";
  return undefined;
}
