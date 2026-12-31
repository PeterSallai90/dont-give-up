// The patch round on the board (#165): where Mira stands and where a group drawn round 0 0 turns
// and grows. The painting is round/board-view.ts.
import {
  createBoardView,
  type ArtLayer,
  type BoardView,
  type LayerPlace,
  type LayerState,
} from "../round/board-view";
import { PATCH_BOARD, PATCH_MIRA, PATCH_SAFE } from "./art-values";

/** The groups drawn round the point 0 0, which is moved to a nail spot. */
const ON_SPOT = /^(nail_|struck_|mark_|hit_|hammer_)/u;
/** The groups that move; each gets its own compositor layer. */
const MOVING = /^(gust|struck_|mark_|hit_|hammer_)/u;
const MIRA: LayerState = {
  id: "mira",
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  opacity: 1,
  visible: true,
};

function place({ id, box }: ArtLayer): LayerPlace {
  // Mira is drawn in her own units.
  const onBoard =
    id === "mira"
      ? {
          x: box.x * PATCH_MIRA.scale + PATCH_MIRA.x,
          y: box.y * PATCH_MIRA.scale + PATCH_MIRA.y,
          w: box.w * PATCH_MIRA.scale,
          h: box.h * PATCH_MIRA.scale,
        }
      : box;
  // On a spot, mirroring and growing are about the point 0 0, not the middle of the box.
  const anchor = ON_SPOT.test(id) ? { x: -box.x / box.w, y: -box.y / box.h } : { x: 0.5, y: 0.5 };
  return { box: onBoard, anchor, largest: 1, moving: MOVING.test(id) };
}

export function createPatchView(picture: HTMLElement, art: readonly ArtLayer[]): BoardView {
  const board = createBoardView(picture, art, PATCH_BOARD, PATCH_SAFE, place);
  return {
    resize: (w, h) => board.resize(w, h),
    // She stands beside the view from the first picture to the last.
    show: (layers) => board.show([...layers, MIRA]),
  };
}
