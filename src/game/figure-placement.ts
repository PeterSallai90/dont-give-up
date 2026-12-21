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
  family_huddle: { x: 571, y: 447, w: 458, h: 359 },
  family_walk: { x: 563, y: 341, w: 490, h: 465 },
  mira_basket: { x: 591, y: 339, w: 320, h: 467 },
  lili_reading: { x: 659, y: 513, w: 270, h: 293 },
  lili_tag: { x: 705, y: 411, w: 197, h: 395 },
  dog: { x: 697, y: 504, w: 287, h: 304 },
  dog_sleep: { x: 648, y: 676, w: 297, h: 130 },
};

/** Scene id, then cast entry. An entry without a row here shows its stand-ins or nothing. */
export const PLACEMENTS: Readonly<Record<string, Partial<Record<CastId, Placement>>>> = {
  cabin: {
    mira: { x: 860, y: 754, scale: 0.85 },
    lili: { x: 748, y: 764, scale: 0.85 },
    dani: { x: 964, y: 764, scale: 0.85 },
    // Where the standing family is, at the same size; the blanket ends just above the rug.
    family_huddle: { x: 856, y: 772, scale: 0.85 },
    // In front of Mira, between the children, looking at Dani: right of Dani there is no room, and
    // left of Lili he would hide the stove. He covers her coat and legs and Lili's boots, no face.
    dog: { x: 824, y: 774, scale: 0.85, flip: true },
    // In front of the blanket at Dani's end, low enough to keep Dani's face free. Shown on the
    // night lines only, so he has the box limits of those lines (CAST_BOX_LIMITS).
    dog_sleep: { x: 930, y: 800, scale: 0.85 },
  },
  // On the snow in front of the rear wheel: the ground comes before the box rule (D57). Lili
  // stands nearest to the trunk, so in lili_tag only her arm reaches for the luggage tag.
  cart_camp: {
    mira: { x: 722, y: 883, scale: 0.95 },
    lili: { x: 826, y: 892, scale: 0.95 },
    dani: { x: 627, y: 889, scale: 0.95 },
    // Where she stands anyway; her mitten ends just before the plate of the tag.
    lili_tag: { x: 826, y: 892, scale: 0.95 },
    // The largest size that keeps her hair below the luggage tag and the hem above the limit of
    // the box, so nobody shrinks when the family sits down. The hem is level with the boots.
    family_huddle: { x: 748, y: 892, scale: 0.94 },
    // Right of Lili at the wheel, his tail behind her, and below the plate of the luggage tag.
    dog: { x: 964, y: 884, scale: 0.95, flip: true },
  },
  // The lodge door sets the size here: it is 1.21 times as high as Mira, as in cabin.
  wood_path: {
    mira: { x: 800, y: 775, scale: 0.66 },
    lili: { x: 707, y: 779, scale: 0.66 },
    dani: { x: 889, y: 779, scale: 0.66 },
    // The same size as the standing family, so the door keeps its proportion to Mira.
    family_walk: { x: 800, y: 778, scale: 0.66 },
    // Right of Dani, his tail behind Dani.
    dog: { x: 994, y: 775, scale: 0.66, flip: true },
  },
  manor_gate: {
    mira: { x: 800, y: 762, scale: 0.85 },
    lili: { x: 682, y: 773, scale: 0.85 },
    dani: { x: 912, y: 773, scale: 0.85 },
    // Fits just between the two pillars; the feet are in front of them, on the path.
    family_walk: { x: 800, y: 778, scale: 0.85 },
    // He ran ahead: at the left pillar on the foot of the gate, further back than the family, so
    // smaller. Lili covers only his back and tail; his head stays free.
    dog: { x: 595, y: 742, scale: 0.6 },
  },
  // Lili stands on the left of the light, the guest book lies free on the right.
  cabin_loft: {
    lili: { x: 735, y: 800, scale: 0.95 },
    // She kneels down where she stood; her mitten ends just before the pages of the book.
    lili_reading: { x: 735, y: 800, scale: 0.95 },
  },
  // On the snow before the stump, right of the hazelnuts (D57). Her back edge is cut on 360 x 800.
  wood_clearing: {
    mira: { x: 1030, y: 792, scale: 0.7 },
    // 2 px higher than standing Mira: the basket ends just above the hazelnuts.
    mira_basket: { x: 1030, y: 790, scale: 0.7 },
  },
};
