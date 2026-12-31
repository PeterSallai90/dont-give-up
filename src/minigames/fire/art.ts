// The pictures of the fire round (#21): the groups of fire_stove.svg and Mira in her look, in the
// order they are painted. Loaded when a round starts, not before.
import stoveUrl from "../../assets/minigames/fire_stove.svg?url&no-inline";
import type { Look } from "../../game/character-look";
import { FIGURE_URLS } from "../../render/figure-files";
import { figureLayer, loadLayer, svgLayer, type Box } from "../round/layers";
import { FIRE_MIRA } from "./art-values";

/** Every group of the drawing in paint order; Mira stands before her soot. */
const ORDER = [
  "wall_left",
  "wall_right",
  "stove",
  "flame_low",
  "flame_right",
  "flame_high",
  "wood_dry",
  "wood_fair",
  "wood_good",
  "mark_low",
  "mark_high",
  "smoke_1",
  "smoke_2",
  "smoke_3",
  "final_poor",
  "final_fair",
  "final_good",
  "mira",
  "soot_face",
  "draught",
  "breath_blow",
  "breath_catch",
] as const;

export interface ArtLayer {
  readonly id: string;
  /** Board units; for "mira" and "soot_face" the units of her own drawing. */
  readonly box: Box;
  readonly img: HTMLImageElement;
}

export function fireLayers(
  stove: string,
  mira: string,
  look: Look,
): { id: string; text: string; box: Box }[] {
  return ORDER.map((id) =>
    id === "mira"
      ? { id, text: figureLayer(mira, look, FIRE_MIRA.box), box: FIRE_MIRA.box }
      : { id, ...svgLayer(stove, id) },
  );
}

async function text(url: string | undefined, signal: AbortSignal): Promise<string> {
  if (url === undefined) throw new Error("a picture of the fire round is missing");
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("could not load " + url);
  return response.text();
}

export async function loadArt(look: Look, signal: AbortSignal): Promise<readonly ArtLayer[]> {
  const [stove, mira] = await Promise.all([
    text(stoveUrl, signal),
    text(FIGURE_URLS.get("mira"), signal),
  ]);
  return Promise.all(
    fireLayers(stove, mira, look).map(async (layer) => ({
      id: layer.id,
      box: layer.box,
      img: await loadLayer(layer.text, layer.box, signal),
    })),
  );
}
