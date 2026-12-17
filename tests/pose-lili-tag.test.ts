import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ART_LOOKS, applyLook, parseSvgTree, shapeBox, svgNodes } from "../tools/art/lib";
import { poseArtTests } from "./helpers/pose-art";

// #113: lili_tag.svg, Lili reaching up to the luggage tag, in three looks. The ids are the ids of
// lili.svg. Size: in cart_camp Lili is placed at (826, 892, 0.95) (plan addendum 2 of #107), so
// the tag at board (944, 538) is sheet (924, 427). Plan addendum of #112 and #113: the focal box
// holds the plate, not the string, and the hand touches it: the raised hand ends at sheet x 900
// to 902 and y 400 to 447. The width stays 320 (feet centred on x 800); the height 401 still
// holds, the head top of standing Lili is near sheet y 411 and the hand reaches about as high.
// The sameSize rule keeps the body as big as standing Lili.
poseArtTests({
  id: "lili_tag",
  issue: 113,
  looks: true,
  groups: ["body", "head", "accent", "arm_right", "arm_left", "eyes_open", "face_neutral"],
  lookParts: ["arm_right", "arm_left", "body", "head", "accent"],
  face: "open",
  maxWidth: 320,
  maxHeight: 401,
  centre: "feet",
  sameSize: { group: "body", file: "lili", of: "body" },
});

const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

type Box = { x0: number; y0: number; x1: number; y1: number };

function shownShapes(look: (typeof ART_LOOKS)[number]): Box[] {
  const svg = applyLook(readFileSync("src/assets/characters/lili_tag.svg", "utf8"), look);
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

describe("#113: the raised hand in lili_tag.svg", () => {
  for (const look of ART_LOOKS) {
    it(`AC 1, 2: ${look}: the raised hand is the rightmost point, y 400 to 447`, () => {
      const shapes = shownShapes(look);
      expect(shapes.length).toBeGreaterThan(0);
      const right = Math.max(...shapes.map((s) => s.x1));
      expect(right).toBeGreaterThanOrEqual(900);
      expect(right).toBeLessThanOrEqual(902);
      const tip = shapes.filter((s) => s.x1 >= right - 6);
      // no shape that reaches as far right sits low, and one of them is the hand itself
      for (const s of tip) expect(s.y0).toBeLessThan(447);
      expect(tip.some((s) => (s.y0 + s.y1) / 2 >= 400 && (s.y0 + s.y1) / 2 <= 447)).toBe(true);
    });
  }
});
