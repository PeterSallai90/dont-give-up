// The pictures of the patch round (#165): the groups of patch_wall.svg for the material in play and
// Mira in her look, in the order they are painted. Loaded when a round starts, not before.
import wallUrl from "../../assets/minigames/patch_wall.svg?url&no-inline";
import type { Look } from "../../game/character-look";
import { FIGURE_URLS } from "../../render/figure-files";
import type { ArtLayer } from "../round/board-view";
import { figureLayer, loadLayer, svgLayer, type Box } from "../round/layers";
import { PATCH_MIRA, PATCH_SPOTS } from "./art-values";
import type { Material } from "./values";

export type { ArtLayer };

/**
 * The layers in paint order, each with the group it is drawn from. Every nail that stays has its
 * own layer per spot; struck_ is the nail just struck, painted over the hammer.
 */
function order(material: Material): readonly (readonly [id: string, group: string])[] {
  const own = (...ids: string[]): (readonly [string, string])[] => ids.map((id) => [id, id]);
  const nails = (nail: string): (readonly [string, string])[] =>
    PATCH_SPOTS.map((_, i) => [`${nail}_${i}`, nail]);
  return [
    ...own("wall_left", "wall_right", "wall_top", "wall", "strips", "gust"),
    ...own(`${material}_flat`, `${material}_half`, `${material}_billow`),
    ...own(`${material}_final_good`, `${material}_final_fair`, `${material}_final_poor`),
    ...own("spots"),
    ...nails("nail_clean"),
    ...nails("nail_bent"),
    ...own("mark_lit", "mark_flat", "hit_clean", "hit_bent", "hammer_up", "hammer_down"),
    ["struck_clean", "nail_clean"],
    ["struck_bent", "nail_bent"],
  ];
}

export function patchLayers(
  wall: string,
  mira: string,
  look: Look,
  material: Material,
): { id: string; text: string; box: Box }[] {
  return [
    ...order(material).map(([id, group]) => ({ id, ...svgLayer(wall, group) })),
    { id: "mira", text: figureLayer(mira, look, PATCH_MIRA.box), box: PATCH_MIRA.box },
  ];
}

async function text(url: string | undefined, signal: AbortSignal): Promise<string> {
  if (url === undefined) throw new Error("a picture of the patch round is missing");
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("could not load " + url);
  return response.text();
}

export async function loadArt(
  look: Look,
  material: Material,
  signal: AbortSignal,
): Promise<readonly ArtLayer[]> {
  const [wall, mira] = await Promise.all([
    text(wallUrl, signal),
    text(FIGURE_URLS.get("mira"), signal),
  ]);
  // A drawing used in several places is decoded once; the others are copies of its image.
  const drawn = new Map<string, Promise<HTMLImageElement>>();
  async function copy(first: Promise<HTMLImageElement>): Promise<HTMLImageElement> {
    const img = (await first).cloneNode() as HTMLImageElement;
    await img.decode();
    signal.throwIfAborted();
    return img;
  }
  return Promise.all(
    patchLayers(wall, mira, look, material).map(async ({ id, box, text: svg }) => {
      const first = drawn.get(svg);
      const img = first ? copy(first) : loadLayer(svg, box, signal);
      if (!first) drawn.set(svg, img);
      return { id, box, img: await img };
    }),
  );
}
