import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ART_LOOKS, applyLook, groupBox, parseSvgTree, shapeBox, svgNodes } from "../tools/art/lib";
import { poseArtTests } from "./helpers/pose-art";

// #111 Part A: mira_basket.svg, Mira standing with a wicker basket on her bent arm, in three
// looks. The ids are the ids of mira.svg, plus a shared group `basket`. Size 410 by 467 (plan of
// #109, for #111). The sameSize rule keeps her head as big as standing Mira.
//
// Centre rule: "feet", not the box. Standing Mira's box is x 675 to 911 and her feet are x 731.6
// to 868.4 (centre 800). The basket sticks out on the viewer's left, so a box centred on x 800
// within 10 would leave at most 6 units beyond her own left edge and no room for it.
poseArtTests({
  id: "mira_basket",
  issue: 111,
  looks: true,
  groups: [
    "body",
    "head",
    "accent",
    "arm_right",
    "arm_left",
    "basket",
    "eyes_open",
    "face_neutral",
  ],
  lookParts: ["arm_right", "arm_left", "body", "head", "accent"],
  face: "open",
  maxWidth: 410,
  maxHeight: 467,
  centre: "feet",
  sameSize: { group: "head", file: "mira", of: "head" },
});

// The limits that follow come from the row of mira_basket in wood_clearing in
// src/game/figure-placement.ts, (1030, 790, 0.7) since #111 Part B (standing Mira keeps y 792),
// and from figure-rules.ts there (D57). Board x = 1030 + 0.7 * (sheet x - 800), board y =
// 790 + 0.7 * (sheet y - 800).
//  - Right edge: the core of wood_clearing ends at board x 1108, so sheet x 911 (standing Mira,
//    worn, ends at 910.6).
//  - Hazelnuts: the box is board x 811 to 942, y 736 to 810. Board x 942 is sheet x 674.3 and
//    board y 736 is sheet y 722.9. The limit of 720 stays and is a little stricter.
//    Whatever is left of sheet x 674 must end above sheet y 720. Standing Mira's left edge is
//    675.5, so only the basket and its arm can break this.
//  - Rose hips (board x 536 to 764): board x 764 is sheet x 420. The 410 width with the right
//    edge at 911 keeps the left edge at 501 or more, so they are never reached.
// If Part B moves the row, these numbers are calculated again from the new row.
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

type Box = { x0: number; y0: number; x1: number; y1: number };

const read = (look: (typeof ART_LOOKS)[number]): string =>
  applyLook(readFileSync("src/assets/characters/mira_basket.svg", "utf8"), look);

function shownShapes(look: (typeof ART_LOOKS)[number]): Box[] {
  const out: Box[] = [];
  for (const n of svgNodes(parseSvgTree(read(look)))) {
    if (!SHAPES.has(n.name)) continue;
    let hidden = false;
    for (let e: typeof n | null = n; e; e = e.parent)
      if (e.attrs["display"] === "none") hidden = true;
    const b = hidden ? null : shapeBox(n);
    if (b) out.push(b);
  }
  return out;
}

describe("#111: the basket and the limits of wood_clearing in mira_basket.svg", () => {
  for (const look of ART_LOOKS) {
    it(`AC 2: ${look}: nothing is right of sheet x 911 (board 1108)`, () => {
      const shapes = shownShapes(look);
      expect(shapes.length).toBeGreaterThan(0);
      expect(Math.max(...shapes.map((s) => s.x1))).toBeLessThanOrEqual(911);
    });

    it(`AC 2: ${look}: what is left of sheet x 674 ends above sheet y 720 (hazelnuts)`, () => {
      const shapes = shownShapes(look);
      expect(shapes.length).toBeGreaterThan(0);
      const left = shapes.filter((s) => s.x0 < 674);
      // the basket sticks out on the left, so this is not an empty check
      expect(left.length).toBeGreaterThan(0);
      for (const s of left) expect(s.y1).toBeLessThanOrEqual(720);
    });

    it(`AC 1, 2: ${look}: the basket hangs low on the viewer's left, under the shoulder`, () => {
      const b = groupBox(read(look), "basket");
      expect(b, "basket box").not.toBeNull();
      if (!b) return;
      expect((b.x0 + b.x1) / 2).toBeLessThan(760);
      expect(b.x0).toBeGreaterThanOrEqual(501);
      expect(b.y0).toBeGreaterThanOrEqual(520);
      expect(b.y1).toBeLessThanOrEqual(720);
      // it is a basket, not a speck
      expect(b.x1 - b.x0).toBeGreaterThanOrEqual(60);
      expect(b.y1 - b.y0).toBeGreaterThanOrEqual(50);
    });

    it(`AC 3: ${look}: Mira stands upright, her head where it is in mira.svg`, () => {
      const mine = groupBox(read(look), "head");
      const theirs = groupBox(
        applyLook(readFileSync("src/assets/characters/mira.svg", "utf8"), look),
        "head",
      );
      expect(mine).not.toBeNull();
      expect(theirs).not.toBeNull();
      if (!mine || !theirs) return;
      expect(Math.abs((mine.x0 + mine.x1) / 2 - (theirs.x0 + theirs.x1) / 2)).toBeLessThanOrEqual(
        8,
      );
      expect(Math.abs(mine.y0 - theirs.y0)).toBeLessThanOrEqual(8);
    });

    // D57: on 360 x 800 the crop ends at board x 1070 (sheet x 857); eyes and mouth must be in it.
    for (const id of ["eyes_open", "face_neutral"]) {
      it(`AC 2: ${look}: ${id} is left of sheet x 857, inside the 360 x 800 crop`, () => {
        const box = groupBox(read(look), id);
        expect(box?.x1 ?? Number.POSITIVE_INFINITY).toBeLessThanOrEqual(857);
      });
    }
  }

  it("AC 1: the basket is the same drawing in all three looks (a shared group)", () => {
    const boxes = ART_LOOKS.map((l) => groupBox(read(l), "basket"));
    for (const b of boxes) expect(b).not.toBeNull();
    const [first, ...rest] = boxes;
    for (const b of rest) expect(b).toEqual(first);
    const svg = readFileSync("src/assets/characters/mira_basket.svg", "utf8");
    const m = /<g id="basket"[\s\S]*?\n {2}<\/g>/u.exec(svg);
    expect(m, "basket group").not.toBeNull();
    expect(m?.[0] ?? "").not.toMatch(/id="look_/u);
  });
});
