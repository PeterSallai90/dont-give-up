import type { Box } from "./figure-placement";

// The box rule of the figures (#107 AC 8, D56): the numbers behind PLACEMENTS. Board px
// (1600 x 1200). Only tests and tools import this file, so it is not in the bundle. Measured with
// the real story box on all story lines, EN and HU; measure again when the longest lines or the
// box style change. Choice menus, the tutorial card and Patch are not part of the rule (D56).

/** The part of the board that every screen shows: each figure box lies inside it. */
export const FIGURE_CORE: Box = { x: 530, y: 240, w: 540, h: 720 };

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

/** Upright and large screens: the feet end at or above it. Sideways: the top is above it. */
export const BOX_LIMITS: Readonly<Record<string, BoxLimits>> = {
  cabin: { ...OUTDOORS, "360x640": 781, "360x800": 865 },
  cart_camp: OUTDOORS,
  wood_path: OUTDOORS,
  wood_clearing: OUTDOORS,
  cabin_loft: SHORT_LINES,
  manor_gate: SHORT_LINES,
};

/** What the story points at in each picture: no figure box may overlap it, edges may touch. */
export const FOCAL_BOXES: Readonly<Record<string, readonly (Box & { what: string })[]>> = {
  cabin: [{ what: "hole and patches", x: 420, y: 245, w: 188, h: 105 }],
  cart_camp: [{ what: "luggage tag", x: 916, y: 512, w: 49, h: 47 }],
  wood_path: [{ what: "lark", x: 671, y: 312, w: 258, h: 149 }],
  manor_gate: [
    { what: "sign", x: 644, y: 254, w: 309, h: 51 },
    { what: "bushes", x: 0, y: 893, w: 1600, h: 307 },
  ],
  wood_clearing: [
    { what: "rose hips", x: 536, y: 500, w: 228, h: 230 },
    { what: "hazelnuts", x: 811, y: 736, w: 166, h: 74 },
  ],
  cabin_loft: [{ what: "guest book", x: 847, y: 769, w: 205, h: 100 }],
};
