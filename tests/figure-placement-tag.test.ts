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

// #113 Part B: the placement row of lili_tag (src/game/figure-placement.ts), its figure box, the
// new focal box of the cart (the plate of the luggage tag, not its string) and the fallback to
// standing Lili. The one-rectangle rule holds: no exception (plan of #113 Part B, section 1). The
// look stays the owner's judgment on the previews.

afterEach(() => vi.restoreAllMocks());

const SCENE = "cart_camp";
const ROW: Placement = { x: 826, y: 892, scale: 0.95 };
const STEP = 0.25; // board px
const POSE = readFileSync("src/assets/characters/lili_tag.svg", "utf8");
const BOARD = readFileSync("src/assets/scenes/cart_camp.svg", "utf8");
const TRIO: CastId[] = ["mira", "lili", "dani"];
const WITH_TAG: CastId[] = ["mira", "lili_tag", "dani"];

/** The box of the file in all three looks, outlines included, rounded outwards. */
function measuredBox(): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const look of LOOK_NAMES)
    for (const id of topIds("lili_tag")) {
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
 * The drawn plate of the luggage tag (the path filled #D6DBDF inside the group "tag") as its own
 * group on a copy of the board, wrapped in the transform of the group "cart". The whole group
 * "tag" is not used: it holds the string, which the mitten may touch.
 */
const PLATE_ID = "plate";
function plateSvg(): string {
  const cart = /<g id="cart" (transform="[^"]*")>/.exec(BOARD);
  expect(cart, "cart group").not.toBeNull();
  const tag = /<g id="tag">([\s\S]*?)<\/g>/.exec(BOARD);
  expect(tag, "tag group").not.toBeNull();
  const plate = /<path [^>]*fill="#D6DBDF"[^>]*\/>/.exec(tag![1]!);
  expect(plate, "plate path").not.toBeNull();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">
<g id="${PLATE_ID}" ${cart![1]}>${plate![0]}</g></svg>`;
}

/** The box of the drawn plate on the board. */
function plateBox(): { x0: number; y0: number; x1: number; y1: number } {
  const b = groupBox(plateSvg(), PLATE_ID);
  expect(b, "plate box").not.toBeNull();
  return b!;
}

/**
 * The area (board px squared) where the drawn pose lies on the drawn plate, in the given look at
 * the given placement. Both are rasterised in steps of 0.25 board px.
 */
function drawnOverlap(look: (typeof LOOK_NAMES)[number], p: Placement): number {
  const svg = plateSvg();
  const nb = plateBox();
  const scene = drawnMask(svg, PLATE_ID, nb, STEP)!;
  const shownPose = applyLook(POSE, look);
  const cell = STEP / p.scale; // sheet units
  const region = {
    x0: 800 + (nb.x0 - p.x) / p.scale,
    x1: 800 + (nb.x1 - p.x) / p.scale,
    y0: 800 + (nb.y0 - p.y) / p.scale,
    y1: 800 + (nb.y1 - p.y) / p.scale,
  };
  let cells = 0;
  for (const top of topIds("lili_tag")) {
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

/** The lower edge (board y) of the raised mitten, the largest of the three looks. */
function mittenBottom(p: Placement): number {
  let y1 = -Infinity;
  for (const look of LOOK_NAMES) {
    const b = groupBox(applyLook(POSE, look), "accent_arm_left");
    expect(b, "accent_arm_left " + look).not.toBeNull();
    y1 = Math.max(y1, p.y + (b!.y1 - 800) * p.scale);
  }
  return y1;
}

const files = (xs: readonly { spec: { file: string }; alpha: number }[]): (string | number)[][] =>
  xs.map((f) => [f.spec.file, f.alpha]);

describe("AC 2: the figure box of lili_tag", () => {
  it("has a FIGURE_BOXES row that is the measured box of the file", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const row = FIGURE_BOXES.lili_tag;
    expect(row, "FIGURE_BOXES.lili_tag").toBeDefined();
    expect(row).toEqual(measuredBox());
  });
});

describe("AC 2: the placement row of lili_tag", () => {
  it("has one row, in cart_camp only, without a flip", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_tag;
    expect(p, SCENE).toBeDefined();
    expect(p?.flip).toBeFalsy();
    for (const [scene, rows] of Object.entries(PLACEMENTS))
      if (scene !== SCENE) expect(rows.lili_tag, scene).toBeUndefined();
  });

  it("the row is 826, 892, 0.95: where standing Lili stands", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.lili_tag).toEqual(ROW);
    expect(PLACEMENTS[SCENE]?.lili_tag).toEqual(PLACEMENTS[SCENE]?.lili);
  });

  it("the rows of standing Mira, Lili and Dani in cart_camp did not move", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.mira).toEqual({ x: 722, y: 883, scale: 0.95 });
    expect(PLACEMENTS[SCENE]?.lili).toEqual(ROW);
    expect(PLACEMENTS[SCENE]?.dani).toEqual({ x: 627, y: 889, scale: 0.95 });
  });

  it("the box rule: left, right, top, lowest edge and the ground (D56, D57)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_tag;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.lili_tag, "FIGURE_BOXES.lili_tag").toBeDefined();
    const r = figureRect(FIGURE_BOXES.lili_tag!, p!);
    expect(r.x0).toBeGreaterThanOrEqual(CORE.left);
    expect(r.x1).toBeLessThanOrEqual(rightLimit(SCENE));
    expect(r.y0).toBeGreaterThanOrEqual(CORE.top);
    expect(r.y0).toBeLessThan(LIMITS[SCENE]!.top);
    expect(r.y1).toBeLessThanOrEqual(LIMITS[SCENE]!.bottom);
    expect(p!.y).toBeGreaterThanOrEqual(GROUND[SCENE]!);
  });

  it("the right edge of her rectangle is at board 920 to 923 (a short hand fails)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_tag;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.lili_tag, "FIGURE_BOXES.lili_tag").toBeDefined();
    const r = figureRect(FIGURE_BOXES.lili_tag!, p!);
    expect(r.x1).toBeGreaterThanOrEqual(920);
    expect(r.x1).toBeLessThanOrEqual(923);
  });

  it("the one rectangle overlaps no focal box of cart_camp (no exception)", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_tag;
    expect(p, SCENE).toBeDefined();
    expect(FIGURE_BOXES.lili_tag, "FIGURE_BOXES.lili_tag").toBeDefined();
    const r = figureRect(FIGURE_BOXES.lili_tag!, p!);
    FOCAL[SCENE]!.forEach((f, i) => expect(overlaps(r, f), "focal " + i).toBe(false));
  });

  it("the raised mitten and the plate end above 610 (above the phone box)", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_tag;
    expect(p, SCENE).toBeDefined();
    expect(mittenBottom(p!)).toBeLessThan(610);
    expect(plateBox().y1).toBeLessThan(610);
  });

  it("the exception list stays exactly mira_basket in wood_clearing", () => {
    expect(BOX_EXCEPTIONS).toEqual([{ scene: "wood_clearing", entry: "mira_basket" }]);
  });
});

describe("AC 2: the focal box of the cart holds the plate, not the string", () => {
  it("FOCAL_BOXES.cart_camp is the luggage tag plate: 923, 512, 43, 47", () => {
    expect(FOCAL_BOXES.cart_camp).toEqual([
      { what: "luggage tag plate", x: 923, y: 512, w: 43, h: 47 },
    ]);
  });

  it("the test copy of the box starts at 923 too", () => {
    expect(FOCAL.cart_camp).toEqual([{ x0: 923, y0: 512, x1: 966, y1: 559 }]);
  });

  it("the drawn plate lies inside the focal box", () => {
    const f = FOCAL_BOXES.cart_camp?.[0];
    expect(f, "FOCAL_BOXES.cart_camp").toBeDefined();
    const b = plateBox();
    expect(b.x0).toBeGreaterThanOrEqual(f!.x);
    expect(b.y0).toBeGreaterThanOrEqual(f!.y);
    expect(b.x1).toBeLessThanOrEqual(f!.x + f!.w);
    expect(b.y1).toBeLessThanOrEqual(f!.y + f!.h);
  });

  it("the drawn pose is off the drawn plate at the row of the code", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.lili_tag;
    expect(p, SCENE).toBeDefined();
    for (const look of LOOK_NAMES) expect(drawnOverlap(look, p!), look).toBe(0);
  });

  it("the drawing check can fail: at x 832 the hand lies on the plate in a look", () => {
    const sum = LOOK_NAMES.reduce((n, look) => n + drawnOverlap(look, { ...ROW, x: 832 }), 0);
    expect(sum).toBeGreaterThan(0);
  });

  it("the drawing check is clean at the planned row 826, 892, 0.95", () => {
    for (const look of LOOK_NAMES) expect(drawnOverlap(look, ROW), look).toBe(0);
  });
});

describe("AC 1 and 5: the pose is shown, and standing Lili is the fallback", () => {
  it("the file is one of the character files of the build", () => {
    expect(FIGURE_FILES.has("lili_tag" as CastId)).toBe(true);
  });

  it("with the file: Mira, lili_tag and Dani, in the cast look, at their rows", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    for (const look of LOOK_NAMES) {
      const plan = inCastOrder(figurePlan(SCENE, shown(WITH_TAG, look), FIGURE_FILES));
      expect(plan.map((q) => [q.entry, q.file, q.look])).toEqual([
        ["mira", "mira", look],
        ["dani", "dani", look],
        ["lili_tag", "lili_tag", look],
      ]);
      expect(plan.map((q) => q.place)).toEqual([
        PLACEMENTS[SCENE]?.mira,
        PLACEMENTS[SCENE]?.dani,
        PLACEMENTS[SCENE]?.lili_tag,
      ]);
      expect(plan[2]?.place).toEqual(ROW);
    }
  });

  it("from the standing trio: Lili stays until the pose has loaded, then one fade", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.last().map((f) => f.alpha)).toEqual([1, 1, 1]);
    const arts = new Map(r.created.map((a) => [a.spec.file, a]));
    const standing = arts.get("lili")!;
    const others = [arts.get("mira")!, arts.get("dani")!];
    const from = r.frames.length;
    r.setHold(true);
    r.d.want(SCENE, shown(WITH_TAG, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE);
    expect(r.series(standing, from).every((a) => a === 1)).toBe(true);
    expect(r.visible()).toHaveLength(3);
    await r.land();
    r.clock.run(r.FADE * 2);
    const pose = r.created.find((a) => a.spec.file === "lili_tag");
    expect(pose, "the pose was loaded").toBeDefined();
    const up = r.series(pose!, from);
    expect(up.length).toBeGreaterThan(2);
    for (let i = 1; i < up.length; i++) expect(up[i]!).toBeGreaterThanOrEqual(up[i - 1]!);
    expect(files(r.last()).sort()).toEqual([
      ["dani", 1],
      ["lili_tag", 1],
      ["mira", 1],
    ]);
    expect(r.last().find((f) => f.spec.file === "lili_tag")?.spec.place).toEqual(ROW);
    for (const o of others) expect(r.series(o, from).every((a) => a === 1)).toBe(true);
    expect(r.loads.filter((s) => s.file === "mira")).toHaveLength(1);
    expect(r.loads.filter((s) => s.file === "dani")).toHaveLength(1);
    expect(r.loads.filter((s) => s.file === "lili_tag")).toHaveLength(1);
    expect(r.violations).toEqual([]);
  });

  it("the next line: the standing trio is back, Mira and Dani stay at 1", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(WITH_TAG, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(
      r
        .last()
        .map((f) => f.spec.file)
        .sort(),
    ).toEqual(["dani", "lili_tag", "mira"]);
    const mira = r.created.find((a) => a.spec.file === "mira")!;
    const dani = r.created.find((a) => a.spec.file === "dani")!;
    const from = r.frames.length;
    r.d.want(SCENE, shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(files(r.last()).sort()).toEqual([
      ["dani", 1],
      ["lili", 1],
      ["mira", 1],
    ]);
    expect(r.series(mira, from).every((a) => a === 1)).toBe(true);
    expect(r.series(dani, from).every((a) => a === 1)).toBe(true);
    // standing Lili is loaded again here: no fixed number of loads is expected for her
    expect(r.violations).toEqual([]);
  });

  it("AC 5, a failed load with the trio there: all three stay at alpha 1", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["lili_tag"] });
    r.d.want(SCENE, shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const trio = [...r.created];
    const from = r.frames.length;
    expect(() => r.d.want(SCENE, shown(WITH_TAG, "worn"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    for (const a of trio)
      expect(
        r.series(a, from).every((x) => x === 1),
        a.spec.file,
      ).toBe(true);
    expect(files(r.last()).sort()).toEqual([
      ["dani", 1],
      ["lili", 1],
      ["mira", 1],
    ]);
    expect(r.loads.filter((s) => s.file === "lili_tag")).toHaveLength(1);
    expect(r.loads.filter((s) => s.file === "lili")).toHaveLength(1);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("AC 5, a failed load without them: the standing trio shows", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["lili_tag"] });
    expect(() => r.d.want(SCENE, shown(WITH_TAG, "mended"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    const last = r.last();
    expect(files(last).sort()).toEqual([
      ["dani", 1],
      ["lili", 1],
      ["mira", 1],
    ]);
    for (const f of last) expect(f.spec.look).toBe("mended");
    expect(last.find((f) => f.spec.file === "lili")?.spec.place).toEqual(ROW);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("AC 5, without the file: the standing trio at its rows, in the same look", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    const without = new Set<CastId>([...FIGURE_FILES].filter((f) => f !== "lili_tag"));
    for (const look of LOOK_NAMES) {
      const plan = inCastOrder(figurePlan(SCENE, shown(WITH_TAG, look), without));
      expect(plan.map((q) => [q.entry, q.file, q.look])).toEqual([
        ["mira", "mira", look],
        ["lili", "lili", look],
        ["dani", "dani", look],
      ]);
      expect(plan.map((q) => q.place)).toEqual([
        PLACEMENTS[SCENE]?.mira,
        PLACEMENTS[SCENE]?.lili,
        PLACEMENTS[SCENE]?.dani,
      ]);
    }
  });
});
