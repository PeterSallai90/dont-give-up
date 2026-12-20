/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyLook, drawnMask, groupBox } from "../tools/art/lib";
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
  CORE,
  figureRect,
  FOCAL,
  GROUND,
  LIMITS,
  LOOK_NAMES,
  overlaps,
  partBoxes,
  rightLimit,
  topIds,
} from "./helpers/figure-geometry";

// #111 Part B: the placement row of mira_basket (src/game/figure-placement.ts), its figure box and
// the box rule for the one scene that shows it, wood_clearing. The one rectangle of the whole
// figure overlaps the hazelnuts box (it holds empty space under the basket, and no drawn part is
// there), so this entry is checked per part and per drawing (plan of #111, section 1). The look
// stays the owner's judgment on the previews.

afterEach(() => vi.restoreAllMocks());

const SCENE = "wood_clearing";
const ROW: Placement = { x: 1030, y: 790, scale: 0.7 };
const STEP = 0.25; // board px
const POSE = readFileSync("src/assets/characters/mira_basket.svg", "utf8");
const BOARD = readFileSync("src/assets/scenes/wood_clearing.svg", "utf8");

/** The box of the file in all three looks, outlines included, rounded outwards. */
function measuredBox(): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const look of LOOK_NAMES)
    for (const id of topIds("mira_basket")) {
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
 * The area (board px squared) where the drawn pose lies on the drawn group `id` of wood_clearing,
 * in the given look at the given placement. Both are rasterised in steps of 0.25 board px.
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
  for (const top of topIds("mira_basket")) {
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

describe("AC 2: the figure box of mira_basket", () => {
  it("has a FIGURE_BOXES row that is the measured box of the file", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const row = FIGURE_BOXES.mira_basket;
    expect(row, "FIGURE_BOXES.mira_basket").toBeDefined();
    expect(row).toEqual(measuredBox());
  });

  it("the part rectangles together give the same box, so no part escapes", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const parts = partBoxes("mira_basket");
    expect(parts.length).toBeGreaterThan(0);
    const x0 = Math.min(...parts.map((q) => q.box.x));
    const y0 = Math.min(...parts.map((q) => q.box.y));
    const x1 = Math.max(...parts.map((q) => q.box.x + q.box.w));
    const y1 = Math.max(...parts.map((q) => q.box.y + q.box.h));
    expect(FIGURE_BOXES.mira_basket, "FIGURE_BOXES.mira_basket").toBeDefined();
    const b = FIGURE_BOXES.mira_basket!;
    expect(b.x).toBeLessThanOrEqual(x0);
    expect(b.y).toBeLessThanOrEqual(y0);
    expect(b.x + b.w).toBeGreaterThanOrEqual(x1);
    expect(b.y + b.h).toBeGreaterThanOrEqual(y1);
    expect(b.x + b.w - x1).toBeLessThan(1);
    expect(b.y + b.h - y1).toBeLessThan(1);
  });
});

describe("AC 2: the placement row of mira_basket", () => {
  it("has one row, in wood_clearing only, without a flip", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.mira_basket;
    expect(p, SCENE).toBeDefined();
    expect(p?.flip).toBeFalsy();
    for (const [scene, rows] of Object.entries(PLACEMENTS))
      if (scene !== SCENE) expect(rows.mira_basket, scene).toBeUndefined();
  });

  it("the row is 1030, 790, 0.7: the scale of standing Mira there, 2 px higher", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.mira_basket).toEqual(ROW);
    expect(PLACEMENTS[SCENE]?.mira_basket?.scale).toBe(PLACEMENTS[SCENE]?.mira?.scale);
  });

  it("the row of standing Mira in wood_clearing did not move", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.mira).toEqual({ x: 1030, y: 792, scale: 0.7 });
  });

  it("the box rule: left, right (1108), top, lowest edge and the ground (D56, D57)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.mira_basket;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.mira_basket, "FIGURE_BOXES.mira_basket").toBeDefined();
    const r = figureRect(FIGURE_BOXES.mira_basket!, p!);
    expect(r.x0).toBeGreaterThanOrEqual(CORE.left);
    expect(r.x1).toBeLessThanOrEqual(rightLimit(SCENE));
    expect(r.y0).toBeGreaterThanOrEqual(CORE.top);
    expect(r.y0).toBeLessThan(LIMITS[SCENE]!.top);
    expect(r.y1).toBeLessThanOrEqual(LIMITS[SCENE]!.bottom);
    expect(p!.y).toBeGreaterThanOrEqual(GROUND[SCENE]!);
  });

  it("no part rectangle overlaps a focal box of wood_clearing", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.mira_basket;
    expect(p, SCENE).toBeDefined();
    const bad: string[] = [];
    for (const part of partBoxes("mira_basket"))
      FOCAL[SCENE]!.forEach((f, i) => {
        if (overlaps(figureRect(part.box, p!), f)) bad.push(`${part.look} ${part.id} focal ${i}`);
      });
    expect(bad).toEqual([]);
  });

  it("the drawn pose does not lie on the drawn hazelnuts or rose hips, in any look", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.mira_basket;
    expect(p, SCENE).toBeDefined();
    for (const look of LOOK_NAMES)
      for (const id of ["hazelnuts", "rose_hips"])
        expect(drawnOverlap(look, p!, id), `${look} on ${id}`).toBe(0);
  });

  it("the drawing check can fail: at y 792 the basket lies on a nut in a look", () => {
    const sum = LOOK_NAMES.reduce(
      (n, look) => n + drawnOverlap(look, { ...ROW, y: 792 }, "hazelnuts"),
      0,
    );
    expect(sum).toBeGreaterThan(0);
  });

  it("the drawing check is clean at the planned row 1030, 790, 0.7", () => {
    for (const look of LOOK_NAMES)
      for (const id of ["hazelnuts", "rose_hips"])
        expect(drawnOverlap(look, ROW, id), `${look} on ${id}`).toBe(0);
  });

  it("the eyes and the mouth are left of board x 1070 (the 360 x 800 crop, D57)", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.mira_basket;
    expect(p, SCENE).toBeDefined();
    for (const look of LOOK_NAMES)
      for (const id of ["eyes_open", "face_neutral"]) {
        const b = groupBox(applyLook(POSE, look), id);
        expect(b, `${look} ${id}`).not.toBeNull();
        expect(p!.x + (b!.x1 - 800) * p!.scale, `${look} ${id}`).toBeLessThanOrEqual(1070);
      }
  });
});

describe("AC 1 and 5: the pose is shown, and standing Mira is the fallback", () => {
  const STANDING: Placement = { x: 1030, y: 792, scale: 0.7 };

  it("the file is one of the character files of the build", () => {
    expect(FIGURE_FILES.has("mira_basket" as CastId)).toBe(true);
  });

  it("with the file: exactly one figure, mira_basket, in the cast look, at its row", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    for (const look of LOOK_NAMES) {
      const plan = figurePlan(SCENE, shown(["mira_basket"], look), FIGURE_FILES);
      expect(plan.map((q) => [q.entry, q.file, q.look])).toEqual([
        ["mira_basket", "mira_basket", look],
      ]);
      expect(plan[0]?.place).toEqual(PLACEMENTS[SCENE]?.mira_basket);
      expect(plan[0]?.place).toEqual(ROW);
    }
  });

  it("the pose loads and shows alone, fully visible, with no violation", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(["mira_basket"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.last().map((f) => [f.spec.file, f.alpha])).toEqual([["mira_basket", 1]]);
    expect(r.last()[0]?.spec.place).toEqual(ROW);
    expect(r.loads.map((s) => s.file)).toEqual(["mira_basket"]);
    expect(r.violations).toEqual([]);
  });

  it("AC 5, a failed load: standing Mira fades in at 1030, 792, 0.7", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["mira_basket"] });
    expect(() => r.d.want(SCENE, shown(["mira_basket"], "mended"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    const last = r.last();
    expect(last.map((f) => f.spec.file)).toEqual(["mira"]);
    expect(last[0]?.alpha).toBe(1);
    expect(last[0]?.spec.look).toBe("mended");
    expect(last[0]?.spec.place).toEqual(STANDING);
    expect(r.loads.filter((s) => s.file === "mira_basket")).toHaveLength(1);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("AC 5, without the file: standing Mira at her row, in the same look", async () => {
    const { figurePlan } = await planApi();
    const without = new Set<CastId>([...FIGURE_FILES].filter((f) => f !== "mira_basket"));
    for (const look of LOOK_NAMES) {
      const plan = inCastOrder(figurePlan(SCENE, shown(["mira_basket"], look), without));
      expect(plan.map((q) => [q.entry, q.file, q.look])).toEqual([["mira", "mira", look]]);
      expect(plan[0]?.place).toEqual(STANDING);
    }
  });
});
