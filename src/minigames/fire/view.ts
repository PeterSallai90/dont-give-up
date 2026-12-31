// The fire round on the board (#21): where the flames, the breath and Mira stand. The painting is
// round/board-view.ts.
import {
  createBoardView,
  type ArtLayer,
  type BoardView,
  type LayerPlace,
} from "../round/board-view";
import { FIRE_BOARD, FIRE_FLAME_Y, FIRE_MIRA, FIRE_SAFE } from "./art-values";

/** A flame is laid out this much larger than drawn, so stretching it never blurs it. */
const LARGEST: Readonly<Record<string, number>> = {
  flame_low: 2,
  flame_right: 1.4,
  flame_high: 1.2,
};
/** The groups that move; each gets its own compositor layer. */
const MOVING = /^(flame_|smoke_|breath_|draught)/u;
/** Where the flames stand on the board. */
const FLAME_FOOT_X = 770;

function place({ id, box }: ArtLayer): LayerPlace {
  // Mira and her soot are drawn in her own units.
  const onBoard =
    id === "mira" || id === "soot_face"
      ? {
          x: box.x * FIRE_MIRA.scale + FIRE_MIRA.x,
          y: box.y * FIRE_MIRA.scale + FIRE_MIRA.y,
          w: box.w * FIRE_MIRA.scale,
          h: box.h * FIRE_MIRA.scale,
        }
      : box;
  let anchor = { x: 0.5, y: 0.5 };
  if (id.startsWith("flame_")) {
    anchor = { x: (FLAME_FOOT_X - box.x) / box.w, y: (FIRE_FLAME_Y.at0 - box.y) / box.h };
  } else if (id === "breath_blow") {
    // The puffs start at her mouth, at the right end.
    anchor = { x: 1, y: 0.5 };
  }
  return { box: onBoard, anchor, largest: LARGEST[id] ?? 1, moving: MOVING.test(id) };
}

export function createFireView(picture: HTMLElement, art: readonly ArtLayer[]): BoardView {
  return createBoardView(picture, art, FIRE_BOARD, FIRE_SAFE, place);
}
