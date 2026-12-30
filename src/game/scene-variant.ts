// The picture of a hope band (#76 AC 22) and of the minigame results (#89, #166), made from the
// file text: the hidden groups detail_steady_* (steady and bright), detail_bright_* (bright) and the
// one detail_patch_<band> and detail_fire_<band> of the results lose their display="none". Nothing
// else changes; the low band without a result is the file as authored. The visible hope groups come
// from the id prefix, so there is no id table. Pure text work: no Pixi, no DOM.

import type { Band } from "../story/bands";
import type { HopeBand } from "./hope-band";
import type { SceneResults } from "./scene-results";

type PatchPart = `+patch_${Band}`;
type FirePart = `+fire_${Band}`;

/** The forms with results are built in variantOf and read in sceneVariant, nowhere else. */
export type SceneVariant =
  | Exclude<HopeBand, "low">
  | `${HopeBand}${PatchPart}`
  | `${HopeBand}${FirePart}`
  | `${HopeBand}${PatchPart}${FirePart}`;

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

/** The pictures that show a minigame result. */
export const RESULT_DETAIL_FILES: ReadonlySet<string> = new Set(["cabin.svg"]);

/** The variant a file is loaded in; undefined is the file as authored. */
export function variantOf(
  file: string,
  band: HopeBand | undefined,
  results?: SceneResults,
): SceneVariant | undefined {
  const shown = RESULT_DETAIL_FILES.has(file) ? results : undefined;
  const patch: PatchPart | "" = shown?.patch ? `+patch_${shown.patch}` : "";
  const fire: FirePart | "" = shown?.fire ? `+fire_${shown.fire}` : "";
  if (patch || fire) return `${band ?? "low"}${patch}${fire}` as SceneVariant;
  return band === undefined || band === "low" || !HOPE_DETAIL_FILES.has(file) ? undefined : band;
}

/** The opening tag of a hope or result detail group. */
const DETAIL = /<g\b[^>]*\bid="detail_((?:steady|bright|patch|fire)_[^"]*)"[^>]*>/gu;

export function sceneVariant(svgText: string, variant: HopeBand | SceneVariant): string {
  const [band, ...results] = variant.split("+");
  if (band === "low" && results.length === 0) return svgText;
  return svgText.replace(DETAIL, (tag: string, id: string) => {
    const shown =
      id.startsWith("patch_") || id.startsWith("fire_")
        ? results.includes(id)
        : band !== "low" && (id.startsWith("steady_") || band === "bright");
    return shown ? tag.replace(/\s+display="none"/u, "") : tag;
  });
}
