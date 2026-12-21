// The numbers of the box rule (#107 AC 8, technical plan and addenda, D56, D57), kept here by the
// tester so the tests do not read them from the code under test. Board px (1600 x 1200).
import { readFileSync } from "node:fs";
import { coverFit } from "../../src/game/scene-fit";
import { applyLook, groupBox } from "../../tools/art/lib";
import type { Box, CastId, Placement } from "./figure-api";
import { parseSvg } from "./svg-art";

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
  cabin: { bottom: 781, top: 791 },
  // D57: the feet stand on the ground of the picture, so two outdoor scenes may go lower
  // (addendum 2). On 360 x 800 both keep 901, so there the feet are above the box.
  cart_camp: { bottom: 898, top: 791 },
  wood_path: { bottom: 785, top: 791 },
  wood_clearing: { bottom: 797, top: 791 },
  cabin_loft: { bottom: 809, top: 791 },
  manor_gate: { bottom: 809, top: 791 },
};

/**
 * The limits of one entry (#114 Part B, plan section 3): the sleeping Patch is shown on the night
 * lines only, so his lowest edge is 809 (the longest line shown over him) and he has no top
 * limit, because he is fully hidden on the two sideways phones (D56). Every other entry has the
 * limits of its scene.
 */
export const DOG_SLEEP_LIMIT = { scene: "cabin", entry: "dog_sleep", bottom: 809 } as const;
export function limitsOf(
  scene: string,
  entry: string,
): { bottom: number; top?: number } | undefined {
  if (scene === DOG_SLEEP_LIMIT.scene && entry === DOG_SLEEP_LIMIT.entry)
    return { bottom: DOG_SLEEP_LIMIT.bottom };
  return LIMITS[scene];
}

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
  // the plate of the luggage tag, not its string (#113): a mitten may touch the string
  cart_camp: [{ x0: 923, y0: 512, x1: 966, y1: 559 }],
  wood_path: [{ x0: 709, y0: 250, x1: 891, y1: 356 }],
  manor_gate: [
    { x0: 644, y0: 254, x1: 953, y1: 305 },
    { x0: 0, y0: 893, x1: 1600, y1: 1200 },
  ],
  wood_clearing: [
    { x0: 536, y0: 500, x1: 764, y1: 730 },
    { x0: 811, y0: 736, x1: 942, y1: 810 },
  ],
  // the pages of the guest book, not the rim of its cover (#112): a hand may touch them
  cabin_loft: [{ x0: 858, y0: 769, x1: 1052, y1: 869 }],
};

/**
 * The entries whose box rule is checked per part and per drawing and not by the one rectangle of
 * the whole figure (#111 plan, section 1). The list is exactly this; every other figure keeps the
 * one-rectangle rule. A test fails if the list grows or if the exception is no longer needed.
 */
export const BOX_EXCEPTIONS: readonly { scene: string; entry: CastId }[] = [
  { scene: "wood_clearing", entry: "mira_basket" },
];
export const isBoxException = (scene: string, entry: string): boolean =>
  BOX_EXCEPTIONS.some((e) => e.scene === scene && e.entry === entry);

export const LOOK_NAMES = ["gaunt", "worn", "mended"] as const;

/** One top group of a figure file in one look, as a box on the 1600 x 1200 sheet (not rounded). */
export interface Part {
  look: (typeof LOOK_NAMES)[number];
  id: string;
  box: Box;
}

/** The ids of the top groups of a character file, in file order. */
export function topIds(file: string): string[] {
  const svg = readFileSync(`src/assets/characters/${file}.svg`, "utf8");
  return parseSvg(svg)
    .children.map((c) => c.attrs["id"])
    .filter((x): x is string => x !== undefined);
}

/** The rectangle of every top group (outlines included) of a file, in each of the three looks. */
export function partBoxes(file: string): Part[] {
  const svg = readFileSync(`src/assets/characters/${file}.svg`, "utf8");
  const out: Part[] = [];
  for (const look of LOOK_NAMES) {
    const shown = applyLook(svg, look);
    for (const id of topIds(file)) {
      const b = groupBox(shown, id);
      if (b) out.push({ look, id, box: { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 } });
    }
  }
  return out;
}

/**
 * The figure box on the board for a placement: left, top, right, bottom. A mirrored figure (flip)
 * is mirrored around the sheet point 800: left = x + (800 - box.x - box.w) x scale (#104).
 */
export function figureRect(box: Box, p: Placement): Rect {
  const x0 = p.flip ? p.x + (800 - box.x - box.w) * p.scale : p.x + (box.x - 800) * p.scale;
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
