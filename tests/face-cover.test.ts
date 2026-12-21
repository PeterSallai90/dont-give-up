import { describe, expect, it } from "vitest";
import * as model from "../src/dev/variants-model";
import { coverFit } from "../src/game/scene-fit";
import {
  FACE_BOXES,
  FROM_BEHIND,
  coveredShare,
  faceBoxes,
  faceCover,
  type Rect,
} from "../src/game/face-cover";
import { isCastId, type CastId } from "../src/game/cast-tag";
import { FIGURE_BOXES } from "../src/game/figure-placement";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

// #139 AC 15: the face-measuring code has one source for the game, the tools and the variants
// page, in src/game/face-cover.ts. The blocks of tests/variants-model.test.ts and
// tests/variants-glass.test.ts that exercise it are repeated here on the new import path.

describe("#139 AC 15: one source, not a copy", () => {
  it("the variants page reads the same functions and rows", () => {
    expect(model.coveredShare).toBe(coveredShare);
    expect(model.faceCover).toBe(faceCover);
    expect(model.faceBoxes).toBe(faceBoxes);
    expect(model.FACE_BOXES).toBe(FACE_BOXES);
  });
  it("the face rows of Mira, Lili and Dani are in the table (sheet px, 1600 x 1200)", () => {
    expect(FACE_BOXES["mira"]).toEqual({ mira: { x: 750, y: 397, w: 100, h: 92 } });
    expect(FACE_BOXES["lili"]).toEqual({ lili: { x: 760, y: 448, w: 80, h: 68 } });
    expect(FACE_BOXES["dani"]).toEqual({ dani: { x: 755, y: 580, w: 90, h: 62 } });
    expect(Object.keys(FACE_BOXES["family_huddle"] ?? {}).sort()).toEqual(["dani", "lili", "mira"]);
  });
  it("every pose file of the family has a row, a pose from behind an empty one", () => {
    for (const f of ["family_walk", "mira_basket", "lili_reading", "lili_tag", "dog", "dog_sleep"])
      expect(Object.hasOwn(FACE_BOXES, f), f).toBe(true);
    expect(FACE_BOXES["family_walk"]).toEqual({});
  });
});

describe("#139 AC 2: a face under the box counts as covered", () => {
  const box = { x: 8, y: 200, w: 624, h: 152 };
  it("a face above the box, or only touching its top edge, is not covered", () => {
    expect(coveredShare({ x: 100, y: 100, w: 40, h: 50 }, box)).toBe(0);
    expect(coveredShare({ x: 100, y: 150, w: 40, h: 50 }, box)).toBe(0);
  });
  it("a face whose last pixel row is inside the box is covered by that share", () => {
    expect(coveredShare({ x: 100, y: 160, w: 40, h: 50 }, box)).toBeCloseTo(0.2, 6);
  });
  it("a face fully inside the box is covered whole", () => {
    expect(coveredShare({ x: 100, y: 220, w: 40, h: 50 }, box)).toBe(1);
  });
  it("a face beside the box is not covered, one half outside its width is half covered", () => {
    expect(coveredShare({ x: 640, y: 250, w: 40, h: 50 }, box)).toBe(0);
    expect(coveredShare({ x: 618, y: 250, w: 28, h: 40 }, box)).toBeCloseTo(0.5, 6);
  });
  it("there is no opacity parameter: the answer is the same whatever the background", () => {
    expect(coveredShare.length).toBe(2);
  });
});

describe("#139 AC 2: faces of a figure plan in board and screen px", () => {
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  const spec = (file: string, place: { x: number; y: number; scale: number; flip?: boolean }) =>
    ({ entry: file, file, look: "worn", place }) as never;
  it("a face box is placed like the figure: the sheet point (800, 800) is the feet", () => {
    const [mira] = faceBoxes([spec("mira", { x: 1000, y: 900, scale: 0.5 })]);
    expect(mira?.who).toBe("mira");
    expect(mira?.box).toEqual({ x: 975, y: 900 + (397 - 800) * 0.5, w: 50, h: 46 });
  });
  it("a flip mirrors the face around the figure's x", () => {
    const place = { x: 1000, y: 900, scale: 1, flip: true };
    const [lili] = faceBoxes([spec("lili", place)]);
    expect(lili?.box.x).toBeCloseTo(2 * 1000 - (1000 + (760 + 80 - 800)), 6);
    expect(lili?.box.w).toBe(80);
  });
  it("a pose from behind has no face to cover", () => {
    expect(faceBoxes([spec("family_walk", { x: 800, y: 800, scale: 1 })])).toEqual([]);
  });
  it("faceCover reports the covered share per person in screen px", () => {
    const view = { w: 640, h: 360 };
    const figures = [spec("dani", { x: 800, y: 800, scale: 0.4 })];
    const f = coverFit(view.w, view.h);
    const [face] = faceBoxes(figures);
    const top = f.y + (face as { box: Rect }).box.y * f.scale;
    const faceH = (face as { box: Rect }).box.h * f.scale;
    const half = { x: 0, y: top + faceH / 2, w: view.w, h: view.h };
    expect(faceCover({ figures, view, box: half })).toEqual([
      { who: "dani", share: expect.closeTo(0.5, 3) },
    ]);
    expect(faceCover({ figures, view, box: { x: 0, y: top + faceH, w: view.w, h: 50 } })).toEqual([
      { who: "dani", share: 0 },
    ]);
  });
});

describe("#150 AC 11: a face row for every figure file", () => {
  const placed: CastId[] = readdirSync(resolve(__dirname, "../src/assets/characters"))
    .map((f) => f.replace(/\.svg$/u, ""))
    .filter(isCastId);

  it("the files of today are all there", () => {
    expect(placed.sort()).toEqual(
      [
        "mira",
        "lili",
        "dani",
        "family_huddle",
        "family_walk",
        "mira_basket",
        "lili_reading",
        "lili_tag",
        "dog",
        "dog_sleep",
      ].sort(),
    );
  });
  it("every file has its own row (a new pose adds it in the same pull request)", () => {
    for (const f of placed) expect(Object.hasOwn(FACE_BOXES, f), f).toBe(true);
  });
  it("a row is empty exactly for the files marked from behind", () => {
    expect(FROM_BEHIND, "FROM_BEHIND in src/game/face-cover.ts").toBeDefined();
    expect([...FROM_BEHIND]).toEqual(["family_walk"]);
    const empty = placed.filter((f) => Object.keys(FACE_BOXES[f] ?? {}).length === 0);
    expect(empty).toEqual([...FROM_BEHIND]);
  });
  it("each face box lies inside the figure box of its file (sheet px, 1600 x 1200)", () => {
    for (const f of placed) {
      const outer = FIGURE_BOXES[f];
      expect(outer, f).toBeDefined();
      const o = outer as Rect;
      for (const [who, b] of Object.entries(FACE_BOXES[f] ?? {})) {
        const at = f + " " + who;
        expect(b.x, at).toBeGreaterThanOrEqual(o.x);
        expect(b.y, at).toBeGreaterThanOrEqual(o.y);
        expect(b.x + b.w, at).toBeLessThanOrEqual(o.x + o.w);
        expect(b.y + b.h, at).toBeLessThanOrEqual(o.y + o.h);
      }
    }
  });
});
