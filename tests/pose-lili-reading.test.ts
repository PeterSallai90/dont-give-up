import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ART_LOOKS, applyLook, groupBox, parseSvgTree, shapeBox, svgNodes } from "../tools/art/lib";
import { poseArtTests } from "./helpers/pose-art";

// #112 Part A: lili_reading.svg, Lili kneeling beside the open guest book, in three looks. The ids
// are the ids of lili.svg. The book is not in the file. Size 320 by 320 (plan of #109). She faces
// the viewer's right, where the book is. The sameSize rule keeps her head as big as standing Lili.
poseArtTests({
  id: "lili_reading",
  issue: 112,
  looks: true,
  groups: ["body", "head", "accent", "eyes_open", "face_neutral"],
  lookParts: ["body", "head", "accent"],
  face: "open",
  maxWidth: 320,
  maxHeight: 320,
  sameSize: { group: "head", file: "lili", of: "head" },
});

// The plan says "her face above sheet y 645". The head group (braids included) is 197.9 to 210.1
// high (sameSize) and starts at sheet y 480 or lower (320 high, ending at y 800 to 806), so it
// ends at y 677.9 or lower; the head group cannot be tested against 645. The face groups are.
// The chin has no group of its own; whether it is above 645 is left to the review.
describe("#112: where her face is in lili_reading.svg", () => {
  for (const look of ART_LOOKS) {
    for (const id of ["eyes_open", "face_neutral"]) {
      it(`AC 2: ${look}: ${id} is above sheet y 645, so the story box does not cover it`, () => {
        const svg = applyLook(readFileSync("src/assets/characters/lili_reading.svg", "utf8"), look);
        const box = groupBox(svg, id);
        expect(box?.y1 ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(645);
      });
    }
  }
});

// Plan addendum of #112 (issuecomment-7806235635): the hand rests at the guest book. In every
// look the right edge of the whole figure is sheet x 927 to 929 (board 855.7 to 857.6 at
// (735, 800, 0.95)), and it is made by the mitten of the arm on the viewer's right, whose lower
// edge is at sheet y 795 to 806 (the corner of the pages is at y 794 to 806). This holds with the
// helper rules above: the box is centred on x 800 within 10, so the left edge is about 651 to 693
// and the width about 234 to 278, inside the 320 limit. No group id is required for the arm or
// the mitten; the test reads all shown shapes. They must sit inside a top-level group that has an
// id (body is the natural one), because the box rule above only counts such groups.
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

type Box = { x0: number; y0: number; x1: number; y1: number };

function shownShapes(look: (typeof ART_LOOKS)[number]): Box[] {
  const svg = applyLook(readFileSync("src/assets/characters/lili_reading.svg", "utf8"), look);
  const out: Box[] = [];
  for (const n of svgNodes(parseSvgTree(svg))) {
    if (!SHAPES.has(n.name)) continue;
    let hidden = false;
    for (let e: typeof n | null = n; e; e = e.parent)
      if (e.attrs["display"] === "none") hidden = true;
    const b = hidden ? null : shapeBox(n);
    if (b) out.push(b);
  }
  return out;
}

describe("#112: the hand at the book in lili_reading.svg", () => {
  for (const look of ART_LOOKS) {
    it(`AC 1, 2: ${look}: right edge is the mitten, x 927 to 929, its bottom y 795 to 806`, () => {
      const shapes = shownShapes(look);
      expect(shapes.length).toBeGreaterThan(0);
      const right = Math.max(...shapes.map((s) => s.x1));
      expect(right).toBeGreaterThanOrEqual(927);
      expect(right).toBeLessThanOrEqual(929);
      // the shapes that reach as far right as the edge (within 3 units) are the mitten: one has
      // its lower edge at y 795 to 806 and none hangs below the floor line
      const tip = shapes.filter((s) => s.x1 >= right - 3);
      for (const s of tip) expect(s.y1).toBeLessThanOrEqual(806);
      expect(tip.some((s) => s.y1 >= 795 && s.y1 <= 806)).toBe(true);
    });
  }
});
