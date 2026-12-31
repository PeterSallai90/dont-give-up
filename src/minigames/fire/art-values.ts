/**
 * The numbers of the close view of the fire round (#21). Numbers only; the picture is
 * src/assets/minigames/fire_stove.svg, drawn by tools/art/fire-stove.ts from the same numbers.
 * Owner: technical-artist. Everything is in board units, y down, unless a line says otherwise.
 *
 * Place it with placeBoard(picture, FIRE_BOARD, FIRE_SAFE) of src/minigames/round/layout.ts: the
 * stove and Mira then stand in the middle, with the door the draught comes from on the right.
 */

export const FIRE_BOARD = { w: 1200, h: 800 } as const;

/** Fully visible at every size: the stove opening, the marks, the flame, the signs, Mira's face. */
export const FIRE_SAFE = { x: 490, y: 400, w: 710, h: 400 } as const;

/** Mira's face from her fringe to her chin; it is never covered or cut. */
export const FIRE_FACE = { x: 1017, y: 521, w: 150, h: 138 } as const;

/** The tip of the flame at strength 0 and 100. A mark is drawn at y 0; move it to the same y. */
export const FIRE_FLAME_Y = { at0: 722, at100: 422 } as const;

/**
 * The strength at which the tip of each drawn flame is at its place. The foot of all three is at
 * FIRE_FLAME_Y.at0: stretch a flame upwards from there by strength / this number.
 */
export const FIRE_FLAME_DRAWN_AT = { flame_low: 24, flame_right: 57, flame_high: 86 } as const;

/**
 * Mira (src/assets/characters/mira.svg) and the soot on her face, which is drawn in her own units:
 * board = her units x scale + x (and + y). `box` is the part of her drawing to cut out, in her
 * units; it ends a little below the foot of the board.
 */
export const FIRE_MIRA = {
  scale: 1.5,
  x: -108,
  y: -74.5,
  box: { x: 675, y: 339, w: 236, h: 251 },
} as const;
