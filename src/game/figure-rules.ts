import type { Box } from "./figure-placement";

// The ground and box rules of the figures (#107 AC 8, D56, D57): the numbers behind PLACEMENTS.
// Board px (1600 x 1200). Only tests and tools import this file, so it is not in the bundle. The
// box limits come from the real story box on the story lines, EN and HU; run
// tools/art/story-box.ts again when the longest lines or the box style change. Where the ground
// line forces a figure lower than the box allows, the ground comes first (D57): cart_camp and
// wood_clearing have wider limits for it. The limits of cabin_loft leave out the longer lines of
// lili_reading, see BOX_LIMITS. The sleeping Patch has the limits of the night lines, see
// CAST_BOX_LIMITS. Choice menus and the tutorial card are not part of the rule (D56).

/** The part of the board that every screen shows: each figure box lies inside it. */
export const FIGURE_CORE: Box = { x: 530, y: 240, w: 540, h: 720 };

/** Right edge limits that differ from the core: 360 x 800 cuts Mira's edge here (D57). */
export const RIGHT_LIMITS: Readonly<Record<string, number>> = { wood_clearing: 1108 };

/**
 * The base of the nearest thing the figures stand in front of, per scene: the soles (placement y)
 * are on it or below it (D57). A pose that rests on something else gets its own number.
 */
export const GROUND_LINES: Readonly<Record<string, number>> = {
  cabin: 740, // lower edge of the back wall
  cart_camp: 874, // bottom of the rear wheel
  wood_path: 761, // lower edge of the door step
  manor_gate: 742, // foot of the gate, where its shadow starts
  cabin_loft: 784, // lower edge of the back wall with its outline
  wood_clearing: 768, // lower edge of the stump
};

export interface RuleScreen {
  w: number;
  h: number;
  /** A phone held sideways: only the top of a figure must be above the story box. */
  sideways: boolean;
}

export const RULE_SCREENS = {
  "360x640": { w: 360, h: 640, sideways: false },
  "360x800": { w: 360, h: 800, sideways: false },
  "1280x720": { w: 1280, h: 720, sideways: false },
  "1600x720": { w: 1600, h: 720, sideways: false },
  "640x360": { w: 640, h: 360, sideways: true },
  "800x360": { w: 800, h: 360, sideways: true },
} as const satisfies Record<string, RuleScreen>;

export type RuleScreenId = keyof typeof RULE_SCREENS;

/** The top of the highest story box less 8 screen px, as a board y per screen. */
export type BoxLimits = Readonly<Record<RuleScreenId, number>>;

const OUTDOORS: BoxLimits = {
  "360x640": 826,
  "360x800": 901,
  "1280x720": 831,
  "1600x720": 785,
  "640x360": 612,
  "800x360": 610,
};

const SHORT_LINES: BoxLimits = {
  "360x640": 871,
  "360x800": 937,
  "1280x720": 861,
  "1600x720": 809,
  "640x360": 672,
  "800x360": 658,
};

/** The sideways screens with the low box of #139 (68 px high on every line). */
const LOW_BOX = { "640x360": 839, "800x360": 791 } as const;

/** Upright and large screens: the feet end at or above it. Sideways: the top is above it. */
export const BOX_LIMITS: Readonly<Record<string, BoxLimits>> = {
  cabin: { ...OUTDOORS, "360x640": 781, "360x800": 865, ...LOW_BOX },
  cart_camp: { ...OUTDOORS, "360x640": 898, "1280x720": 898, "1600x720": 898, ...LOW_BOX }, // D57
  wood_path: { ...OUTDOORS, ...LOW_BOX },
  wood_clearing: { ...OUTDOORS, "1600x720": 797, ...LOW_BOX }, // D57
  // Measured on the lines with standing Lili. The lines of lili_reading make the box a row higher:
  // 785 at 1600x720, not 809, so there her soles (y 800) are a little behind the box. The ground
  // line (784) leaves only 1 px above that limit, so the ground comes first (D57).
  cabin_loft: { ...SHORT_LINES, ...LOW_BOX },
  manor_gate: { ...SHORT_LINES, ...LOW_BOX },
};

/**
 * The limits of the lines with one cast (named without Patch), by scene, where a figure shows on
 * those lines only. The sleeping Patch lies beside the huddle in the cabin nights; the longer line
 * about the old map, which sets BOX_LIMITS.cabin, never shows there. On a phone held sideways he
 * may be fully behind the box (D56).
 */
export const CAST_BOX_LIMITS: Readonly<Record<string, Readonly<Record<string, BoxLimits>>>> = {
  cabin: {
    family_huddle: { ...SHORT_LINES, "360x640": 826, "360x800": 901, ...LOW_BOX },
  },
};

/**
 * What the story points at in each picture: no figure box may overlap it, edges may touch. A box
 * holds the thing itself, not its trim (the pages, not the rim of the cover; the plate of the tag,
 * not its string), so a hand can touch it. Only mira_basket in wood_clearing is checked per part
 * and per drawing, because the nuts are in the empty space under her basket, see
 * tests/figure-placement-basket.test.ts.
 */
export const FOCAL_BOXES: Readonly<Record<string, readonly (Box & { what: string })[]>> = {
  cabin: [{ what: "hole and patches", x: 420, y: 245, w: 188, h: 105 }],
  cart_camp: [{ what: "luggage tag plate", x: 923, y: 512, w: 43, h: 47 }],
  wood_path: [{ what: "lark", x: 709, y: 250, w: 182, h: 106 }],
  manor_gate: [
    { what: "sign", x: 644, y: 254, w: 309, h: 51 },
    { what: "bushes", x: 0, y: 893, w: 1600, h: 307 },
  ],
  wood_clearing: [
    { what: "rose hips", x: 536, y: 500, w: 228, h: 230 },
    // The last nut (x 947 to 979) is left out: Mira's hand is above it and no drawn part covers it.
    { what: "hazelnuts", x: 811, y: 736, w: 131, h: 74 },
  ],
  cabin_loft: [{ what: "guest book pages", x: 858, y: 769, w: 194, h: 100 }],
};
