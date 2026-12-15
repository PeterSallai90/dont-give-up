import type { CastId } from "./cast-tag";

// Where the figures stand in each scene picture (#107, docs/adr/0009-cast-figures.md). Data only,
// no Pixi. The positions are fixed: they never read the story box or the screen size. They are
// tuned by eye inside the limits of src/game/figure-rules.ts (tests/figure-placement.test.ts).
// The painter draws lower feet (larger y) on top, so in most scenes Mira stands a step behind the
// children. A new pose adds its box to FIGURE_BOXES and one row per scene to PLACEMENTS.

/** The middle of the feet on the 1600 x 1200 board (sheet point 800, 800), and the size. */
export interface Placement {
  x: number;
  y: number;
  scale: number;
  /** Mirrored around x. */
  flip?: boolean;
}

/** A rectangle in board px: the top left corner and the size. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The figure on its own 1600 x 1200 sheet, outlines included, the same for all three looks. */
export const FIGURE_BOXES: Partial<Record<CastId, Box>> = {
  mira: { x: 675, y: 339, w: 236, h: 467 },
  lili: { x: 715, y: 411, w: 170, h: 395 },
  dani: { x: 702, y: 505, w: 196, h: 301 },
};

/** Scene id, then cast entry. An entry without a row here shows its stand-ins or nothing. */
export const PLACEMENTS: Readonly<Record<string, Partial<Record<CastId, Placement>>>> = {
  cabin: {
    mira: { x: 860, y: 754, scale: 0.85 },
    lili: { x: 748, y: 764, scale: 0.85 },
    dani: { x: 964, y: 764, scale: 0.85 },
  },
  // Lili stands nearest to the trunk, so in #113 only her arm moves to reach the luggage tag.
  cart_camp: {
    mira: { x: 706, y: 780, scale: 0.8 },
    lili: { x: 805, y: 780, scale: 0.8 },
    dani: { x: 610, y: 780, scale: 0.8 },
  },
  // The lark on the sign limits the size here: Mira's hair ends just below it.
  wood_path: {
    mira: { x: 800, y: 775, scale: 0.68 },
    lili: { x: 704, y: 779, scale: 0.68 },
    dani: { x: 892, y: 779, scale: 0.68 },
  },
  manor_gate: {
    mira: { x: 800, y: 762, scale: 0.85 },
    lili: { x: 682, y: 773, scale: 0.85 },
    dani: { x: 912, y: 773, scale: 0.85 },
  },
  // Lili stands on the left of the light, the guest book lies free on the right.
  cabin_loft: {
    lili: { x: 735, y: 800, scale: 0.95 },
  },
  // Between the rose hips and the edge of the core, above the hazelnuts by the stump.
  wood_clearing: {
    mira: { x: 991, y: 731, scale: 0.7 },
  },
};
