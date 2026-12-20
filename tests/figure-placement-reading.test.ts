/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyLook, drawnMask, groupBox } from "../tools/art/lib";
import { FOCAL_BOXES } from "../src/game/figure-rules";
import { FIGURE_FILES } from "../src/render/figure-files";
import { figureRig } from "./helpers/figure-rig";
import {
  inCastOrder,
  placementApi,
  planApi,
  micro,
  shown,
  type Box,
  type CastId,
  type Placement,
} from "./helpers/figure-api";
import {
  BOX_EXCEPTIONS,
  CORE,
  figureRect,
  FOCAL,
  GROUND,
  LIMITS,
  LOOK_NAMES,
  overlaps,
  rightLimit,
  topIds,
} from "./helpers/figure-geometry";

// #112 Part B: the placement row of lili_reading (src/game/figure-placement.ts), its figure box,
// the new focal box of the loft (the pages of the guest book, not the rim of its cover) and the
// fallback to standing Lili. The one-rectangle rule holds: no exception (plan of #112 Part B,
// section 1). The look stays the owner's judgment on the previews.

afterEach(() => vi.restoreAllMocks());

const SCENE = "cabin_loft";
const ROW: Placement = { x: 735, y: 800, scale: 0.95 };
const STEP = 0.25; // board px
const POSE = readFileSync("src/assets/characters/lili_reading.svg", "utf8");
const BOARD = readFileSync("src/assets/scenes/cabin_loft.svg", "utf8");

/** The box of the file in all three looks, outlines included, rounded outwards. */
function measuredBox(): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const look of LOOK_NAMES)
    for (const id of topIds("lili_reading")) {
      const b = groupBox(applyLook(POSE, look), id);
      if (!b) continue;
      x0 = Math.min(x0, b.x0);
      y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1);
      y1 = Math.max(y1, b.y1);
    }
  return {
    x: Math.floor(x0),
    y: Math.floor(y0),
    w: Math.ceil(x1) - Math.floor(x0),
    h: Math.ceil(y1) - Math.floor(y0),
  };
}

/**
 * The area (board px squared) where the drawn pose lies on the drawn group `id` of cabin_loft, in
 * the given look at the given placement. Both are rasterised in steps of 0.25 board px.
 */
function drawnOverlap(look: (typeof LOOK_NAMES)[number], p: Placement, id: string): number {
  const nb = groupBox(BOARD, id);
  expect(nb, id).not.toBeNull();
  const scene = drawnMask(BOARD, id, nb!, STEP)!;
  const shownPose = applyLook(POSE, look);
  const cell = STEP / p.scale; // sheet units
  const region = {
    x0: 800 + (nb!.x0 - p.x) / p.scale,
    x1: 800 + (nb!.x1 - p.x) / p.scale,
    y0: 800 + (nb!.y0 - p.y) / p.scale,
    y1: 800 + (nb!.y1 - p.y) / p.scale,
  };
  let cells = 0;
  for (const top of topIds("lili_reading")) {
    const m = drawnMask(shownPose, top, region, cell);
    if (!m) continue;
    for (let j = 0; j < m.ny; j++)
      for (let i = 0; i < m.nx; i++) {
        if (!m.data[j * m.nx + i]) continue;
        const bx = p.x + (m.x0 + (i + 0.5) * cell - 800) * p.scale;
        const by = p.y + (m.y0 + (j + 0.5) * cell - 800) * p.scale;
        const si = Math.floor((bx - scene.x0) / STEP);
        const sj = Math.floor((by - scene.y0) / STEP);
        if (si < 0 || sj < 0 || si >= scene.nx || sj >= scene.ny) continue;
        if (scene.data[sj * scene.nx + si]) cells++;
      }
  }
  return cells * STEP * STEP;
}

/** The box of the drawn pages of the guest book (the path filled #D6DBDF), on the board. */
function pagesBox(): { x0: number; y0: number; x1: number; y1: number } {
  const group = /<g id="guest_book" (transform="[^"]*")>([\s\S]*?)<\/g>/.exec(BOARD);
  expect(group, "guest_book group").not.toBeNull();
  const pages = /<path [^>]*fill="#D6DBDF"[^>]*\/>/.exec(group![2]!);
  expect(pages, "pages path").not.toBeNull();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">
<g id="pages" ${group![1]}>${pages![0]}</g></svg>`;
  const b = groupBox(svg, "pages");
  expect(b, "pages box").not.toBeNull();
  return b!;
}

describe("AC 2: the figure box of lili_reading", () => {
  it("has a FIGURE_BOXES row that is the measured box of the file", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const row = FIGURE_BOXES.lili_reading;
    expect(row, "FIGURE_BOXES.lili_reading").toBeDefined();
    expect(row).toEqual(measuredBox());
  });
});

describe("AC 2: the placement row of lili_reading", () => {
  it("has one row, in cabin_loft only, without a flip", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_reading;
    expect(p, SCENE).toBeDefined();
    expect(p?.flip).toBeFalsy();
    for (const [scene, rows] of Object.entries(PLACEMENTS))
      if (scene !== SCENE) expect(rows.lili_reading, scene).toBeUndefined();
  });

  it("the row is 735, 800, 0.95, the row of standing Lili (she kneels where she stood)", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.lili_reading).toEqual(ROW);
    expect(PLACEMENTS[SCENE]?.lili_reading).toEqual(PLACEMENTS[SCENE]?.lili);
  });

  it("the row of standing Lili in cabin_loft did not move", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.lili).toEqual(ROW);
  });

  it("the box rule: left, right, top, lowest edge and the ground (D56, D57)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_reading;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.lili_reading, "FIGURE_BOXES.lili_reading").toBeDefined();
    const r = figureRect(FIGURE_BOXES.lili_reading!, p!);
    expect(r.x0).toBeGreaterThanOrEqual(CORE.left);
    expect(r.x1).toBeLessThanOrEqual(rightLimit(SCENE));
    expect(r.y0).toBeGreaterThanOrEqual(CORE.top);
    expect(r.y0).toBeLessThan(LIMITS[SCENE]!.top);
    expect(r.y1).toBeLessThanOrEqual(LIMITS[SCENE]!.bottom);
    expect(p!.y).toBeGreaterThanOrEqual(GROUND[SCENE]!);
  });

  it("her own lines: the lowest edge is within 828 and the top above 611", async () => {
    // 1600 x 720 is the D57 exception: there the story box covers her boots (plan, section 2)
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_reading;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.lili_reading, "FIGURE_BOXES.lili_reading").toBeDefined();
    const r = figureRect(FIGURE_BOXES.lili_reading!, p!);
    expect(r.y1).toBeLessThanOrEqual(828);
    expect(r.y0).toBeLessThan(611);
  });

  it("the right edge of her rectangle is at board 855 to 858 (a short hand fails)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_reading;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.lili_reading, "FIGURE_BOXES.lili_reading").toBeDefined();
    const r = figureRect(FIGURE_BOXES.lili_reading!, p!);
    expect(r.x1).toBeGreaterThanOrEqual(855);
    expect(r.x1).toBeLessThanOrEqual(858);
  });

  it("the one rectangle overlaps no focal box of cabin_loft (no exception)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_reading;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.lili_reading, "FIGURE_BOXES.lili_reading").toBeDefined();
    const r = figureRect(FIGURE_BOXES.lili_reading!, p!);
    FOCAL[SCENE]!.forEach((f, i) => expect(overlaps(r, f), "focal " + i).toBe(false));
  });

  it("the exception list stays exactly mira_basket in wood_clearing", () => {
    expect(BOX_EXCEPTIONS).toEqual([{ scene: "wood_clearing", entry: "mira_basket" }]);
  });
});

describe("AC 2: the focal box of the loft holds the pages, not the rim of the cover", () => {
  it("FOCAL_BOXES.cabin_loft is the guest book pages: 858, 769, 194, 100", async () => {
    expect(FOCAL_BOXES.cabin_loft).toEqual([
      { what: "guest book pages", x: 858, y: 769, w: 194, h: 100 },
    ]);
  });

  it("the test copy of the box starts at 858 too", () => {
    expect(FOCAL.cabin_loft).toEqual([{ x0: 858, y0: 769, x1: 1052, y1: 869 }]);
  });

  it("the drawn pages of the book lie inside the focal box", async () => {
    const f = FOCAL_BOXES.cabin_loft?.[0];
    expect(f, "FOCAL_BOXES.cabin_loft").toBeDefined();
    const b = pagesBox();
    expect(b.x0).toBeGreaterThanOrEqual(f!.x);
    expect(b.y0).toBeGreaterThanOrEqual(f!.y);
    expect(b.x1).toBeLessThanOrEqual(f!.x + f!.w);
    expect(b.y1).toBeLessThanOrEqual(f!.y + f!.h);
  });

  it("the drawn pose does not lie on the drawn guest book, in any look", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_reading;
    expect(p, SCENE).toBeDefined();
    for (const look of LOOK_NAMES) expect(drawnOverlap(look, p!, "guest_book"), look).toBe(0);
  });

  it("the drawing check can fail: at x 745 the hand lies on the book in a look", () => {
    const sum = LOOK_NAMES.reduce(
      (n, look) => n + drawnOverlap(look, { ...ROW, x: 745 }, "guest_book"),
      0,
    );
    expect(sum).toBeGreaterThan(0);
  });

  it("the drawing check is clean at the planned row 735, 800, 0.95", () => {
    for (const look of LOOK_NAMES) expect(drawnOverlap(look, ROW, "guest_book"), look).toBe(0);
  });
});

describe("AC 1 and 5: the pose is shown, and standing Lili is the fallback", () => {
  it("the file is one of the character files of the build", () => {
    expect(FIGURE_FILES.has("lili_reading" as CastId)).toBe(true);
  });

  it("with the file: exactly one figure, lili_reading, in the cast look, at its row", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    for (const look of LOOK_NAMES) {
      const plan = figurePlan(SCENE, shown(["lili_reading"], look), FIGURE_FILES);
      expect(plan.map((q) => [q.entry, q.file, q.look])).toEqual([
        ["lili_reading", "lili_reading", look],
      ]);
      expect(plan[0]?.place).toEqual(PLACEMENTS[SCENE]?.lili_reading);
      expect(plan[0]?.place).toEqual(ROW);
    }
  });

  it("from standing Lili: she stays until the pose has loaded, then one fade", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(["lili"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.last().map((f) => [f.spec.file, f.alpha])).toEqual([["lili", 1]]);
    const standing = r.created[0]!;
    const from = r.frames.length;
    r.setHold(true);
    r.d.want(SCENE, shown(["lili_reading"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE);
    expect(r.series(standing, from).every((a) => a === 1)).toBe(true);
    expect(r.visible()).toEqual([standing]);
    await r.land();
    r.clock.run(r.FADE * 2);
    const pose = r.created.find((a) => a.spec.file === "lili_reading");
    expect(pose, "the pose was loaded").toBeDefined();
    const up = r.series(pose!, from);
    expect(up.length).toBeGreaterThan(2);
    for (let i = 1; i < up.length; i++) expect(up[i]!).toBeGreaterThanOrEqual(up[i - 1]!);
    expect(r.last().map((f) => [f.spec.file, f.alpha])).toEqual([["lili_reading", 1]]);
    expect(r.last()[0]?.spec.place).toEqual(ROW);
    expect(r.violations).toEqual([]);
  });

  it("AC 5, a failed load with standing Lili there: she stays at alpha 1", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["lili_reading"] });
    r.d.want(SCENE, shown(["lili"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const standing = r.created[0]!;
    const from = r.frames.length;
    expect(() => r.d.want(SCENE, shown(["lili_reading"], "worn"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.series(standing, from).every((a) => a === 1)).toBe(true);
    expect(r.last().map((f) => [f.spec.file, f.alpha])).toEqual([["lili", 1]]);
    expect(r.loads.filter((s) => s.file === "lili")).toHaveLength(1);
    expect(r.loads.filter((s) => s.file === "lili_reading")).toHaveLength(1);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("AC 5, a failed load without her: standing Lili fades in at 735, 800, 0.95", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["lili_reading"] });
    expect(() => r.d.want(SCENE, shown(["lili_reading"], "mended"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    const last = r.last();
    expect(last.map((f) => f.spec.file)).toEqual(["lili"]);
    expect(last[0]?.alpha).toBe(1);
    expect(last[0]?.spec.look).toBe("mended");
    expect(last[0]?.spec.place).toEqual(ROW);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("AC 5, without the file: standing Lili at her row, in the same look", async () => {
    const { figurePlan } = await planApi();
    const without = new Set<CastId>([...FIGURE_FILES].filter((f) => f !== "lili_reading"));
    for (const look of LOOK_NAMES) {
      const plan = inCastOrder(figurePlan(SCENE, shown(["lili_reading"], look), without));
      expect(plan.map((q) => [q.entry, q.file, q.look])).toEqual([["lili", "lili", look]]);
      expect(plan[0]?.place).toEqual(ROW);
    }
  });
});
