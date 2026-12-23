// The picture of a hope band (#76 AC 22) and of a minigame result (#89), made from the file text:
// the hidden groups detail_steady_* (steady and bright), detail_bright_* (bright) and the one
// detail_patch_<band> of the patch result lose their display="none". Nothing else changes; the low
// band without a result is the file as authored. The visible hope groups come from the id prefix,
// so there is no id table. Pure text work: no Pixi, no DOM.

import type { Band } from "../story/bands";
import type { HopeBand } from "./hope-band";
import type { SceneResults } from "./scene-results";

/** The second form is built in variantOf and read in sceneVariant, nowhere else. */
export type SceneVariant = Exclude<HopeBand, "low"> | `${HopeBand}+patch_${Band}`;

/** The pictures that have hope details. A file not on this list loads as authored at any band. */
export const HOPE_DETAIL_FILES: ReadonlySet<string> = new Set([
  "cart_camp.svg",
  "wood_path.svg",
  "wood_clearing.svg",
  "cabin.svg",
  "cabin_loft.svg",
  "manor_gate.svg",
  "manor_gate.hu.svg",
]);

/** The pictures that show the patch result. */
export const PATCH_DETAIL_FILES: ReadonlySet<string> = new Set(["cabin.svg"]);

const PATCH_MARK = "+patch_";

/** The variant a file is loaded in; undefined is the file as authored. */
export function variantOf(
  file: string,
  band: HopeBand | undefined,
  results?: SceneResults,
): SceneVariant | undefined {
  const patch = PATCH_DETAIL_FILES.has(file) ? results?.patch : undefined;
  if (patch !== undefined) return `${band ?? "low"}${PATCH_MARK}${patch}`;
  return band === undefined || band === "low" || !HOPE_DETAIL_FILES.has(file) ? undefined : band;
}

/** The opening tag of a hope or patch detail group. */
const DETAIL = /<g\b[^>]*\bid="detail_(steady|bright|patch)_([^"]*)"[^>]*>/gu;

export function sceneVariant(svgText: string, variant: HopeBand | SceneVariant): string {
  const [band, patch] = variant.split(PATCH_MARK);
  if (band === "low" && patch === undefined) return svgText;
  return svgText.replace(DETAIL, (tag: string, group: string, name: string) => {
    const shown =
      group === "patch"
        ? name === patch
        : band !== "low" && (group === "steady" || band === "bright");
    return shown ? tag.replace(/\s+display="none"/u, "") : tag;
  });
}
