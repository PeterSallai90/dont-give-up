// The numbers of the box rule (#107 AC 8, technical plan and addenda, D56, D57), kept here by the
// tester so the tests do not read them from the code under test. Board px (1600 x 1200).
import { coverFit } from "../../src/game/scene-fit";
import type { Box, CastId, Placement } from "./figure-api";

/** The figure on its own 1600 x 1200 sheet, the same for all three looks (x, y, w, h). */
export const BOXES: Record<"mira" | "lili" | "dani", Box> = {
  mira: { x: 675, y: 339, w: 236, h: 467 },
  lili: { x: 715, y: 411, w: 170, h: 395 },
  dani: { x: 702, y: 505, w: 196, h: 301 },
};

export const CORE = { left: 530, right: 1070, top: 240, bottom: 960 } as const;

export const SCREENS = [
  { name: "360x640", w: 360, h: 640, upright: true },
  { name: "360x800", w: 360, h: 800, upright: true },
  { name: "1280x720", w: 1280, h: 720, upright: true },
  { name: "1600x720", w: 1600, h: 720, upright: true },
  { name: "640x360", w: 640, h: 360, upright: false },
  { name: "800x360", w: 800, h: 360, upright: false },
] as const;

/**
 * The strictest limits of the addendum. bottom: the lowest edge of a figure on the four screens
 * that are not a sideways phone. top: the figure's top must be above this on the two sideways
 * phones (the legs may be behind the box there, D56).
 */
export const LIMITS: Record<string, { bottom: number; top: number }> = {
  cabin: { bottom: 781, top: 610 },
  // D57: the feet stand on the ground of the picture, so two outdoor scenes may go lower
  // (addendum 2). On 360 x 800 both keep 901, so there the feet are above the box.
  cart_camp: { bottom: 898, top: 610 },
  wood_path: { bottom: 785, top: 610 },
  wood_clearing: { bottom: 797, top: 610 },
  cabin_loft: { bottom: 809, top: 658 },
  manor_gate: { bottom: 809, top: 658 },
};

/**
 * The right edge of the core per scene. Only wood_clearing differs (addendum 2): the 360 x 800
 * crop ends at 1070 and cuts Mira there by at most 38 board px; the other five screens show 1108.
 */
export const RIGHT_LIMITS: Record<string, number> = { wood_clearing: 1108 };
export const rightLimit = (scene: string): number => RIGHT_LIMITS[scene] ?? CORE.right;

/**
 * The ground line of each scene (addendum 2, point 6): the base of the nearest thing the figures
 * stand in front of. The sole of the feet (placement y) must not be above it.
 */
export const GROUND: Record<string, number> = {
  cabin: 740,
  cart_camp: 874,
  wood_path: 761,
  manor_gate: 742,
  cabin_loft: 784,
  wood_clearing: 768,
};

/** The rows the first placement table has: scene to entries. */
export const ROWS: Record<string, readonly CastId[]> = {
  cabin: ["mira", "lili", "dani"],
  cart_camp: ["mira", "lili", "dani"],
  wood_path: ["mira", "lili", "dani"],
  manor_gate: ["mira", "lili", "dani"],
  cabin_loft: ["lili"],
  wood_clearing: ["mira"],
};

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export const FOCAL: Record<string, Rect[]> = {
  cabin: [{ x0: 420, y0: 245, x1: 608, y1: 350 }],
  cart_camp: [{ x0: 916, y0: 512, x1: 965, y1: 559 }],
  wood_path: [{ x0: 671, y0: 312, x1: 929, y1: 461 }],
  manor_gate: [
    { x0: 644, y0: 254, x1: 953, y1: 305 },
    { x0: 0, y0: 893, x1: 1600, y1: 1200 },
  ],
  wood_clearing: [
    { x0: 536, y0: 500, x1: 764, y1: 730 },
    { x0: 811, y0: 736, x1: 942, y1: 810 },
  ],
  cabin_loft: [{ x0: 847, y0: 769, x1: 1052, y1: 869 }],
};

/** The figure box on the board for a placement: left, top, right, bottom. */
export function figureRect(box: Box, p: Placement): Rect {
  const x0 = p.x + (box.x - 800) * p.scale;
  const y0 = p.y + (box.y - 800) * p.scale;
  return { x0, y0, x1: x0 + box.w * p.scale, y1: y0 + box.h * p.scale };
}

/** True when the two rectangles share area; touching edges do not count. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
}

/** The part of the board each screen shows must hold the whole 540 x 720 core. */
export function cropHoldsCore(w: number, h: number): boolean {
  const v = coverFit(w, h).visible;
  const e = 1e-6;
  return (
    v.x <= CORE.left + e &&
    v.x + v.w >= CORE.right - e &&
    v.y <= CORE.top + e &&
    v.y + v.h >= CORE.bottom - e
  );
}
