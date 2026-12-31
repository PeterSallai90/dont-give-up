/**
 * The numbers of the close view of the patch round (#165). Numbers only; the picture is
 * src/assets/minigames/patch_wall.svg, drawn by tools/art/patch-wall.ts from the same numbers.
 * Owner: technical-artist. Everything is in board units, y down, unless a line says otherwise.
 *
 * Place it with placeBoard(picture, PATCH_BOARD, PATCH_SAFE) of src/minigames/round/layout.ts.
 *
 * The marks, the hit signs, the nails and the hammer are drawn once, round the point 0 0: move
 * one to a spot of PATCH_SPOTS by that spot's x and y.
 */

export const PATCH_BOARD = { w: 1200, h: 800 } as const;

/** Fully visible at every size: the hole, the material in every state, the spots, Mira's face. */
export const PATCH_SAFE = { x: 112, y: 400, w: 976, h: 400 } as const;

/** Mira's face from her fringe to her chin; it is never covered or cut. */
export const PATCH_FACE = { x: 140, y: 498, w: 124, h: 115 } as const;

/** The middle of the six nail spots, in the order they light: from left to right. */
export const PATCH_SPOTS = [
  { x: 434, y: 573 },
  { x: 500.5, y: 482 },
  { x: 637, y: 482 },
  { x: 777, y: 482 },
  { x: 913.5, y: 482 },
  { x: 980, y: 573 },
] as const;

/**
 * The hammer comes from the middle of the patch. It is drawn to the right of the nail; from this
 * spot on (counted from 0) it is mirrored about x 0, so that it comes from the left.
 */
export const PATCH_HAMMER_MIRRORED_FROM = 3;

/**
 * Mira (src/assets/characters/mira.svg): board = her units x scale + x (and + y). `box` is the part
 * of her drawing to cut out, in her units; it ends a little below the foot of the board.
 */
export const PATCH_MIRA = {
  scale: 1.24,
  x: -790,
  y: 5.88,
  box: { x: 679, y: 335, w: 236, h: 313 },
} as const;
