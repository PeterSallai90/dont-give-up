// The picture of a hope band, made from the file text (#76 AC 22): the hidden groups
// detail_steady_* (steady and bright) and detail_bright_* (bright) lose their display="none".
// Nothing else changes; the low band is the file as authored. The visible groups come from the id
// prefix, so there is no id table. Pure text work: no Pixi, no DOM.

import type { HopeBand } from "./hope-band";

export type SceneVariant = Exclude<HopeBand, "low">;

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

/** The variant a file is loaded in at a band; undefined is the file as authored. */
export function variantOf(file: string, band: HopeBand | undefined): SceneVariant | undefined {
  return band === undefined || band === "low" || !HOPE_DETAIL_FILES.has(file) ? undefined : band;
}

/** The opening tag of a hope detail group; detail_patch_* never matches. */
const DETAIL = /<g\b[^>]*\bid="detail_(steady|bright)_[^"]*"[^>]*>/gu;

export function sceneVariant(svgText: string, band: HopeBand): string {
  if (band === "low") return svgText;
  return svgText.replace(DETAIL, (tag: string, group: string) =>
    group === "steady" || band === "bright" ? tag.replace(/\s+display="none"/u, "") : tag,
  );
}
