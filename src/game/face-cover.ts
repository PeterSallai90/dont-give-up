// Where the faces are and how much of one a box covers (#139 AC 15). One source for the game, the
// tools and the tests; pure, so it runs in Node. The game reads it for the see-through rule
// (src/game/box-glass.ts, #150).
import type { FigureSpec } from "./figure-plan";
import type { Placement } from "./figure-placement";
import { coverFit } from "./scene-fit";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The share (0 to 1) of the face that lies inside the box; opacity plays no part (BA decision). */
export function coveredShare(face: Rect, box: Rect): number {
  const w = Math.min(face.x + face.w, box.x + box.w) - Math.max(face.x, box.x);
  const h = Math.min(face.y + face.h, box.y + box.h) - Math.max(face.y, box.y);
  if (w <= 0 || h <= 0 || face.w * face.h <= 0) return 0;
  return (w * h) / (face.w * face.h);
}

/**
 * The face of each person and figure file, brow to chin (sheet px, 1600 x 1200), read from the
 * art. Hair, hats and braids are not in it, so they can never switch the box (architect's
 * addendum on #132). A new pose needs a row here: a test fails without one. A pose from behind
 * has an empty row. Patch counts like the family for the see-through rule (D65).
 */
export const FACE_BOXES: Readonly<Record<string, Readonly<Record<string, Rect>>>> = {
  mira: { mira: { x: 750, y: 397, w: 100, h: 92 } },
  lili: { lili: { x: 760, y: 448, w: 80, h: 68 } },
  dani: { dani: { x: 755, y: 580, w: 90, h: 62 } },
  family_huddle: {
    mira: { x: 750, y: 505, w: 102, h: 90 },
    lili: { x: 680, y: 630, w: 63, h: 41 },
    dani: { x: 845, y: 657, w: 100, h: 41 },
  },
  family_walk: {},
  mira_basket: { mira: { x: 750, y: 397, w: 100, h: 92 } },
  // The face of standing Lili, moved and turned by 8 degrees as in the drawing.
  lili_reading: { lili: { x: 776, y: 545, w: 89, h: 79 } },
  // The same margin around eyes, brows and mouth as standing Lili; the head is turned by 5 degrees.
  lili_tag: { lili: { x: 762, y: 440, w: 81, h: 75 } },
  // Patch's face, from the eye patch to the chin.
  dog: { dog: { x: 706, y: 555, w: 106, h: 91 } },
  dog_sleep: { dog: { x: 666, y: 695, w: 100, h: 100 } },
};

/** The files whose pose is seen from behind: only they may have an empty row. */
export const FROM_BEHIND: ReadonlySet<string> = new Set(["family_walk"]);

/** A box of a figure sheet (sheet px) in board px, as the game places the figure. */
export function boardBox(p: Placement, h: Rect): Rect {
  const s = p.scale;
  // The sheet point (800, 800) is the middle of the feet; a flip mirrors around x.
  const x0 = p.x + (h.x - 800) * s;
  const x1 = p.x + (h.x + h.w - 800) * s;
  return p.flip
    ? { x: 2 * p.x - x1, y: p.y + (h.y - 800) * s, w: x1 - x0, h: h.h * s }
    : { x: x0, y: p.y + (h.y - 800) * s, w: x1 - x0, h: h.h * s };
}

/** The faces of a figure plan, in board px (as headBoxes places the heads). */
export function faceBoxes(figures: readonly FigureSpec[]): { who: string; box: Rect }[] {
  return figures.flatMap((spec) =>
    Object.entries(FACE_BOXES[spec.file] ?? {}).map(([who, f]) => ({
      who,
      box: boardBox(spec.place, f),
    })),
  );
}

/** The share (0 to 1) of each face that the box covers, in screen px, for a window size */
export function faceCover(a: {
  figures: readonly FigureSpec[];
  view: { w: number; h: number };
  box: Rect;
}): { who: string; share: number }[] {
  const f = coverFit(a.view.w, a.view.h);
  return faceBoxes(a.figures).map(({ who, box }) => ({
    who,
    share: coveredShare(
      {
        x: f.x + box.x * f.scale,
        y: f.y + box.y * f.scale,
        w: box.w * f.scale,
        h: box.h * f.scale,
      },
      a.box,
    ),
  }));
}
