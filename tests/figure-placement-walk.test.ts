/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyLook, groupBox } from "../tools/art/lib";
import { FIGURE_FILES } from "../src/render/figure-files";
import { coverFit } from "../src/game/scene-fit";
import { figureRig } from "./helpers/figure-rig";
import {
  inCastOrder,
  micro,
  placementApi,
  planApi,
  shown,
  TRIO,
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
  overlaps,
  SCREENS,
} from "./helpers/figure-geometry";
import { parseSvg } from "./helpers/svg-art";

// #110 Part B: the placement rows of family_walk (src/game/figure-placement.ts), its figure box,
// the ground and box rules, and the fall back to the standing trio. The pose is shown only in
// wood_path (the walk to the lodge) and manor_gate (the walk to the end). Rules for every row are
// checked again in tests/figure-placement.test.ts; the look stays the owner's judgment (previews).

afterEach(() => vi.restoreAllMocks());

const SCENES = ["wood_path", "manor_gate"] as const;
const LOOKS = ["gaunt", "worn", "mended"] as const;

/** The box of the file in all three looks, outlines included, rounded outwards (as in mira). */
function measuredBox(): Box {
  const svg = readFileSync("src/assets/characters/family_walk.svg", "utf8");
  const tops = parseSvg(svg)
    .children.map((c) => c.attrs["id"])
    .filter((x): x is string => x !== undefined);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const look of LOOKS) {
    for (const id of tops) {
      const b = groupBox(applyLook(svg, look), id);
      if (!b) continue;
      x0 = Math.min(x0, b.x0);
      y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1);
      y1 = Math.max(y1, b.y1);
    }
  }
  return {
    x: Math.floor(x0),
    y: Math.floor(y0),
    w: Math.ceil(x1) - Math.floor(x0),
    h: Math.ceil(y1) - Math.floor(y0),
  };
}

describe("AC 2: the figure box of family_walk", () => {
  it("has a FIGURE_BOXES row that is the measured box of the file", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const row = FIGURE_BOXES.family_walk;
    expect(row, "FIGURE_BOXES.family_walk").toBeDefined();
    expect(row).toEqual(measuredBox());
  });

  it("the box is at most 500 x 467 and ends on the ground line (y 800 to 806)", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const b = FIGURE_BOXES.family_walk!;
    expect(b.w).toBeLessThanOrEqual(500);
    expect(b.h).toBeLessThanOrEqual(467);
    expect(b.y + b.h).toBeGreaterThanOrEqual(800);
    expect(b.y + b.h).toBeLessThanOrEqual(806);
  });
});

describe("AC 2: the placement rows of family_walk", () => {
  it("has one row in each scene that shows it, without a flip", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const scene of SCENES) {
      const p = PLACEMENTS[scene]?.family_walk;
      expect(p, scene).toBeDefined();
      expect(Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.scale)).toBe(
        true,
      );
      expect(p?.flip, scene).toBeFalsy();
    }
  });

  it("the scale is the standing Mira's scale in the same scene (D60)", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const scene of SCENES) {
      const p = PLACEMENTS[scene]?.family_walk;
      expect(p, scene).toBeDefined();
      expect(p?.scale, scene).toBe(PLACEMENTS[scene]?.mira?.scale);
    }
  });

  it("has no row in the scenes that do not show it", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const scene of ["cabin", "cart_camp", "cabin_loft", "wood_clearing"])
      expect(PLACEMENTS[scene]?.family_walk, scene).toBeUndefined();
  });

  it("the existing rows of the standing figures did not move", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS.wood_path?.mira).toEqual({ x: 800, y: 775, scale: 0.66 });
    expect(PLACEMENTS.wood_path?.lili).toEqual({ x: 707, y: 779, scale: 0.66 });
    expect(PLACEMENTS.wood_path?.dani).toEqual({ x: 889, y: 779, scale: 0.66 });
    expect(PLACEMENTS.manor_gate?.mira).toEqual({ x: 800, y: 762, scale: 0.85 });
    expect(PLACEMENTS.manor_gate?.lili).toEqual({ x: 682, y: 773, scale: 0.85 });
    expect(PLACEMENTS.manor_gate?.dani).toEqual({ x: 912, y: 773, scale: 0.85 });
    expect(PLACEMENTS.cabin?.mira).toEqual({ x: 860, y: 754, scale: 0.85 });
    expect(PLACEMENTS.cart_camp?.lili).toEqual({ x: 826, y: 892, scale: 0.95 });
  });
});

describe("AC 2: the rules hold for the walk in each scene (D56, D57)", () => {
  async function rows(): Promise<[string, Placement, ReturnType<typeof figureRect>][]> {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const box = FIGURE_BOXES.family_walk;
    expect(box, "FIGURE_BOXES.family_walk").toBeDefined();
    return SCENES.map((scene) => {
      const p = PLACEMENTS[scene]?.family_walk;
      expect(p, scene).toBeDefined();
      return [scene, p!, figureRect(box!, p!)];
    });
  }

  it("point 1: the figure box is inside the core of every screen", async () => {
    for (const [scene, , r] of await rows()) {
      expect(r.x0, scene).toBeGreaterThanOrEqual(CORE.left);
      expect(r.x1, scene).toBeLessThanOrEqual(CORE.right);
      expect(r.y0, scene).toBeGreaterThanOrEqual(CORE.top);
      expect(r.y1, scene).toBeLessThanOrEqual(CORE.bottom);
    }
  });

  it("point 2: the lowest edge is above the story box (non-sideways)", async () => {
    for (const [scene, , r] of await rows())
      expect(r.y1, scene).toBeLessThanOrEqual(LIMITS[scene]!.bottom);
  });

  it("point 3: the top is above the story box on the two sideways phones", async () => {
    for (const [scene, , r] of await rows()) expect(r.y0, scene).toBeLessThan(LIMITS[scene]!.top);
  });

  it("point 4: the box does not overlap the lark, the sign or the gate bushes", async () => {
    for (const [scene, , r] of await rows())
      for (const f of FOCAL[scene] ?? []) expect(overlaps(r, f), scene).toBe(false);
  });

  it("point 6 (D57): soles on the ground line, Lili 10 px higher", async () => {
    for (const [scene, p] of await rows()) {
      expect(p.y, scene + " feet y").toBeGreaterThanOrEqual(GROUND[scene]!);
      expect(p.y - 10 * p.scale, scene + " Lili soles y").toBeGreaterThanOrEqual(GROUND[scene]!);
    }
  });

  it("every screen shows the whole core, so the core rule holds on all six screens", () => {
    for (const s of SCREENS) {
      const v = coverFit(s.w, s.h).visible;
      expect(v.x, s.name).toBeLessThanOrEqual(CORE.left + 1e-6);
      expect(v.x + v.w, s.name).toBeGreaterThanOrEqual(CORE.right - 1e-6);
    }
  });
});

describe("AC 1 and 5: the walk is drawn, and the standing trio is the fallback", () => {
  it("the file is one of the character files of the build", () => {
    expect(FIGURE_FILES.has("family_walk" as CastId)).toBe(true);
  });

  it("with the file: one figure in wood_path and manor_gate, cast look", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    for (const scene of SCENES) {
      for (const look of LOOKS) {
        const plan = figurePlan(scene, shown(["family_walk"], look), FIGURE_FILES);
        expect(
          plan.map((p) => [p.entry, p.file, p.look]),
          scene,
        ).toEqual([["family_walk", "family_walk", look]]);
        expect(plan[0]?.place, scene).toEqual(PLACEMENTS[scene]?.family_walk);
      }
    }
  });

  it("with Patch in the cast the walk still shows (Patch himself is #104)", async () => {
    const { figurePlan } = await planApi();
    for (const scene of SCENES) {
      const plan = figurePlan(scene, shown(["family_walk", "dog"]), FIGURE_FILES);
      expect(
        plan.map((p) => p.file),
        scene,
      ).toContain("family_walk");
    }
  });

  it("without the file: the standing trio at the rows of the scene, in both places", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    const without = new Set<CastId>([...FIGURE_FILES].filter((f) => f !== "family_walk"));
    for (const scene of SCENES) {
      const plan = inCastOrder(figurePlan(scene, shown(["family_walk"], "gaunt"), without));
      expect(
        plan.map((p) => [p.entry, p.file, p.look]),
        scene,
      ).toEqual([
        ["mira", "mira", "gaunt"],
        ["lili", "lili", "gaunt"],
        ["dani", "dani", "gaunt"],
      ]);
      for (const p of plan) expect(p.place, scene).toEqual(PLACEMENTS[scene]?.[p.entry]);
    }
  });

  it("a scene without a walk row (cabin) shows the trio even with the file", async () => {
    const { figurePlan } = await planApi();
    const plan = inCastOrder(figurePlan("cabin", shown(["family_walk"]), FIGURE_FILES));
    expect(plan.map((p) => p.file)).toEqual([...TRIO]);
  });

  for (const scene of SCENES) {
    it("a failed load in " + scene + ": the trio fades in instead, the story goes on", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { PLACEMENTS } = await placementApi();
      const r = await figureRig({ files: FIGURE_FILES, fail: ["family_walk"] });
      expect(() => r.d.want(scene, shown(["family_walk"], "mended"), r.own(true))).not.toThrow();
      await micro();
      r.clock.run(r.FADE * 2);
      const last = r.last();
      expect(last.map((f) => f.spec.file).sort()).toEqual(["dani", "lili", "mira"]);
      for (const f of last) {
        expect(f.alpha).toBe(1);
        expect(f.spec.look).toBe("mended");
        expect(f.spec.place).toEqual(PLACEMENTS[scene]?.[f.spec.file as CastId]);
      }
      expect(r.loads.filter((s) => s.file === "family_walk")).toHaveLength(1);
      expect(err).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalled();
      expect(r.violations).toEqual([]);
    });

    it("the walk loads and shows alone in " + scene + " when the file is fine", async () => {
      const r = await figureRig({ files: FIGURE_FILES });
      r.d.want(scene, shown(["family_walk"], "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.last().map((f) => [f.spec.file, f.alpha])).toEqual([["family_walk", 1]]);
      expect(r.loads.map((s) => s.file)).toEqual(["family_walk"]);
      expect(r.violations).toEqual([]);
    });

    it("the walk with Patch in the cast in " + scene + " still shows the walk", async () => {
      const r = await figureRig({ files: FIGURE_FILES });
      r.d.want(scene, shown(["family_walk", "dog"], "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.last().map((f) => f.spec.file)).toContain("family_walk");
      expect(r.violations).toEqual([]);
    });
  }
});
