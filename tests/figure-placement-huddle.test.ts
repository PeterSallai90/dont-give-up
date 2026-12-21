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
import { all, parseSvg, type El } from "./helpers/svg-art";

// #109 Part B: the placement rows of family_huddle (src/game/figure-placement.ts), its figure box,
// the ground and box rules for it, and the fall back to the standing trio. The rules for every row
// are checked again in tests/figure-placement.test.ts; the cases here name the huddle, so a
// failure says which row is wrong. The look and the closeness stay the owner's judgment (previews).
// The huddle is shown only in cart_camp (the lantern story) and in cabin (the supper nights).

afterEach(() => vi.restoreAllMocks());

const SCENES = ["cabin", "cart_camp"] as const;
const LOOKS = ["gaunt", "worn", "mended"] as const;

/** The box of the file in all three looks, outlines included, rounded outwards (as in mira). */
function measuredBox(): Box {
  const svg = readFileSync("src/assets/characters/family_huddle.svg", "utf8");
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

describe("AC 2: the figure box of family_huddle", () => {
  it("has a row in FIGURE_BOXES that is the measured box of the file (all three looks)", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const row = FIGURE_BOXES.family_huddle;
    expect(row, "FIGURE_BOXES.family_huddle").toBeDefined();
    expect(row).toEqual(measuredBox());
  });

  it("the box is inside the size limit of the plan (460 x 360) and on the ground line", async () => {
    const { FIGURE_BOXES } = await placementApi();
    const b = FIGURE_BOXES.family_huddle!;
    expect(b.w).toBeLessThanOrEqual(460);
    expect(b.h).toBeLessThanOrEqual(360);
    expect(b.y + b.h).toBeGreaterThanOrEqual(800);
    expect(b.y + b.h).toBeLessThanOrEqual(806);
  });
});

describe("AC 2: the placement rows of family_huddle", () => {
  it("has one row in each scene that shows it (cabin and cart_camp)", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const scene of SCENES) {
      const p = PLACEMENTS[scene]?.family_huddle;
      expect(p, scene).toBeDefined();
      expect(Number.isFinite(p?.x) && Number.isFinite(p?.y) && Number.isFinite(p?.scale)).toBe(
        true,
      );
      expect(p?.scale ?? 0).toBeGreaterThanOrEqual(0.7);
      expect(p?.scale ?? 9).toBeLessThanOrEqual(1.0);
      expect(p?.flip, scene).toBeFalsy();
    }
  });

  it("has no row in the scenes that do not show it", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const scene of ["wood_path", "manor_gate", "cabin_loft", "wood_clearing"])
      expect(PLACEMENTS[scene]?.family_huddle, scene).toBeUndefined();
  });

  it("the huddle is on the door side of the cabin, right of the middle (plan input)", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS.cabin?.family_huddle?.x ?? 0).toBeGreaterThanOrEqual(800);
  });

  it("the existing rows of the standing figures did not move", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS.cabin?.mira).toEqual({ x: 860, y: 754, scale: 0.85 });
    expect(PLACEMENTS.cart_camp?.lili).toEqual({ x: 826, y: 892, scale: 0.95 });
  });
});

describe("AC 2: the rules hold for the huddle in each scene (D56, D57)", () => {
  async function rows(): Promise<[string, Placement, ReturnType<typeof figureRect>][]> {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    const box = FIGURE_BOXES.family_huddle;
    expect(box, "FIGURE_BOXES.family_huddle").toBeDefined();
    return SCENES.map((scene) => {
      const p = PLACEMENTS[scene]?.family_huddle;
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

  it("point 2: the bottom is above the story box on the four non-sideways screens", async () => {
    for (const [scene, , r] of await rows())
      expect(r.y1, scene).toBeLessThanOrEqual(LIMITS[scene]!.bottom);
  });

  it("point 3: the top is above the story box on the two sideways phones", async () => {
    for (const [scene, , r] of await rows()) expect(r.y0, scene).toBeLessThan(LIMITS[scene]!.top);
  });

  it("point 4: the box does not overlap the hole of the cabin or the luggage tag", async () => {
    for (const [scene, , r] of await rows())
      for (const f of FOCAL[scene] ?? []) expect(overlaps(r, f), scene).toBe(false);
  });

  it("point 6 (D57): the feet are on the ground line, the huddle never hovers", async () => {
    for (const [scene, p] of await rows())
      expect(p.y, scene + " feet y").toBeGreaterThanOrEqual(GROUND[scene]!);
  });

  it("D57 at cart_camp: the huddle sits on the snow at the wheel, y 874 or lower", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(GROUND.cart_camp).toBe(874);
    expect(PLACEMENTS.cart_camp?.family_huddle?.y ?? 0).toBeGreaterThanOrEqual(874);
  });
});

// The calculation behind the rows, from the numbers of the plan (sheet box x 571 to 1029, y 447 to
// 806, so 229 left and right of the feet, 353 up and 6 down), the core, the limits and the focal
// boxes of the helper. A grid over the real rules: it shows that all rules can hold together.
describe("AC 2: the rules can hold together (the calculation)", () => {
  const HUDDLE: Box = { x: 571, y: 447, w: 458, h: 359 };
  function feasible(scene: string, scale: number): Placement[] {
    const out: Placement[] = [];
    for (let x = 500; x <= 1100; x += 2) {
      for (let y = 700; y <= 960; y += 1) {
        const p = { x, y, scale };
        const r = figureRect(HUDDLE, p);
        if (r.x0 < CORE.left || r.x1 > CORE.right || r.y0 < CORE.top || r.y1 > CORE.bottom)
          continue;
        if (y < GROUND[scene]! || r.y1 > LIMITS[scene]!.bottom || !(r.y0 < LIMITS[scene]!.top))
          continue;
        if ((FOCAL[scene] ?? []).some((f) => overlaps(r, f))) continue;
        out.push(p);
      }
    }
    return out;
  }

  it("cabin: there is room at the scale of the standing family there (0.85)", () => {
    expect(feasible("cabin", 0.85).length).toBeGreaterThan(50);
  });

  it("cart_camp: there is room at 0.8 and at 0.9, on the ground line (y 874 or lower)", () => {
    for (const s of [0.8, 0.9]) {
      const rooms = feasible("cart_camp", s);
      expect(rooms.length, "scale " + s).toBeGreaterThan(20);
      expect(Math.min(...rooms.map((p) => p.y))).toBeGreaterThanOrEqual(874);
    }
  });

  it("cart_camp: not at 0.95, the scale of the standing family there (the tag is in the way)", () => {
    expect(feasible("cart_camp", 0.95)).toEqual([]);
  });

  it("every screen shows the whole core, so the core rule holds on all six screens", () => {
    for (const s of SCREENS) {
      const v = coverFit(s.w, s.h).visible;
      expect(v.x, s.name).toBeLessThanOrEqual(CORE.left + 1e-6);
      expect(v.x + v.w, s.name).toBeGreaterThanOrEqual(CORE.right - 1e-6);
    }
  });
});

describe("AC 5: the huddle is drawn, and the standing trio is the fallback", () => {
  it("the file is one of the character files of the build", () => {
    expect(FIGURE_FILES.has("family_huddle" as CastId)).toBe(true);
  });

  it("with the file: one figure in cabin and in cart_camp, in the look of the cast", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    for (const scene of SCENES) {
      for (const look of LOOKS) {
        const plan = figurePlan(scene, shown(["family_huddle"], look), FIGURE_FILES);
        expect(
          plan.map((p) => [p.entry, p.file, p.look]),
          scene,
        ).toEqual([["family_huddle", "family_huddle", look]]);
        expect(plan[0]?.place, scene).toEqual(PLACEMENTS[scene]?.family_huddle);
      }
    }
  });

  it("with the sleeping Patch in the cast the huddle is drawn first and Patch on top", async () => {
    const { figurePlan } = await planApi();
    const plan = figurePlan("cabin", shown(["family_huddle", "dog_sleep"]), FIGURE_FILES);
    expect(plan.map((p) => p.file)).toEqual(["family_huddle", "dog_sleep"]);
  });

  it("without the file: the standing trio at the rows of the scene, in both places", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    const without = new Set<CastId>([...FIGURE_FILES].filter((f) => f !== "family_huddle"));
    for (const scene of SCENES) {
      const plan = inCastOrder(figurePlan(scene, shown(["family_huddle"], "gaunt"), without));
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

  it("a scene without a huddle row (wood_path) shows the trio even with the file", async () => {
    const { figurePlan } = await planApi();
    const plan = inCastOrder(figurePlan("wood_path", shown(["family_huddle"]), FIGURE_FILES));
    expect(plan.map((p) => p.file)).toEqual([...TRIO]);
  });

  for (const scene of SCENES) {
    it("a failed load in " + scene + ": the trio fades in instead, the story goes on", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { PLACEMENTS } = await placementApi();
      const r = await figureRig({ files: FIGURE_FILES, fail: ["family_huddle"] });
      expect(() => r.d.want(scene, shown(["family_huddle"], "mended"), r.own(true))).not.toThrow();
      await micro();
      r.clock.run(r.FADE * 2);
      const last = r.last();
      expect(last.map((f) => f.spec.file).sort()).toEqual(["dani", "lili", "mira"]);
      for (const f of last) {
        expect(f.alpha).toBe(1);
        expect(f.spec.look).toBe("mended");
        expect(f.spec.place).toEqual(PLACEMENTS[scene]?.[f.spec.file as CastId]);
      }
      expect(r.loads.filter((s) => s.file === "family_huddle")).toHaveLength(1);
      expect(err).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalled();
      expect(r.violations).toEqual([]);
    });

    it("the huddle loads and shows alone in " + scene + " when the file is fine", async () => {
      const r = await figureRig({ files: FIGURE_FILES });
      r.d.want(scene, shown(["family_huddle"], "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.last().map((f) => [f.spec.file, f.alpha])).toEqual([["family_huddle", 1]]);
      expect(r.loads.map((s) => s.file)).toEqual(["family_huddle"]);
      expect(r.violations).toEqual([]);
    });
  }
});

describe("AC 6: shapes that are the same in all three looks are drawn once", () => {
  const sig = (e: El): string =>
    e.name +
    JSON.stringify(
      Object.entries(e.attrs)
        .filter(([k]) => k !== "id")
        .sort(),
    );
  const shapes = (g: El): string[] =>
    all(g)
      .filter((e) =>
        ["path", "circle", "ellipse", "rect", "line", "polygon", "polyline"].includes(e.name),
      )
      .map(sig);

  it("no shape sits identically in the gaunt, worn and mended group of the same part", () => {
    const svg = readFileSync("src/assets/characters/family_huddle.svg", "utf8");
    const root = parseSvg(svg);
    const byPart = new Map<string, Map<string, string[]>>();
    for (const g of all(root)) {
      const m = /^look_(gaunt|worn|mended)_(.+)$/u.exec(g.attrs["id"] ?? "");
      if (!m) continue;
      const part = byPart.get(m[2]!) ?? new Map<string, string[]>();
      part.set(m[1]!, shapes(g));
      byPart.set(m[2]!, part);
    }
    const twice: string[] = [];
    for (const [part, looks] of byPart) {
      const [first, ...rest] = [...looks.values()];
      if (looks.size < 3 || !first) continue;
      for (const s of new Set(first))
        if (rest.every((o) => o.includes(s))) twice.push(part + ": " + s.slice(0, 70));
    }
    expect(twice).toEqual([]);
  });
});
