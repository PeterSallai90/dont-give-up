/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyLook, groupBox } from "../tools/art/lib";
import { FACE_BOXES } from "../src/game/face-cover";
import { FIGURE_FILES } from "../src/render/figure-files";
import * as rules from "../src/game/figure-rules";
import { figureRig } from "./helpers/figure-rig";
import {
  micro,
  placementApi,
  planApi,
  shown,
  type Box,
  type CastId,
  type Placement,
} from "./helpers/figure-api";
import {
  CORE,
  DOG_SLEEP_LIMIT,
  figureRect,
  FOCAL,
  GROUND,
  LOOK_NAMES,
  overlaps,
  topIds,
} from "./helpers/figure-geometry";

// #114 Part B: the placement row of dog_sleep (Patch asleep beside the huddle in the cabin
// nights), his figure box, his own box limit (CAST_BOX_LIMITS) and how he is drawn, faded in and
// replaced. The look stays the owner's judgment on the previews. The tags are already in the
// story (tests/story-cast-lines.test.ts) and the drawing in tests/pose-dog-sleep.test.ts.

afterEach(() => vi.restoreAllMocks());

const SCENE = "cabin";
const ROW: Placement = { x: 930, y: 800, scale: 0.85 };
const POSE = readFileSync("src/assets/characters/dog_sleep.svg", "utf8");
const HUDDLE: CastId[] = ["family_huddle"];
const NIGHT: CastId[] = ["family_huddle", "dog_sleep"];
const STANDING: CastId[] = ["mira", "lili", "dani", "dog"];

/** The box of the file in all three looks, outlines included, rounded outwards. */
function measuredBox(): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const look of LOOK_NAMES)
    for (const id of topIds("dog_sleep")) {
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

const files = (xs: readonly { spec: { file: string }; alpha: number }[]): (string | number)[][] =>
  xs.map((f) => [f.spec.file, f.alpha]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));

async function dogRect(p: Placement = ROW): Promise<ReturnType<typeof figureRect>> {
  const { FIGURE_BOXES } = await placementApi();
  expect(FIGURE_BOXES.dog_sleep, "FIGURE_BOXES.dog_sleep").toBeDefined();
  return figureRect(FIGURE_BOXES.dog_sleep!, p);
}

describe("AC 2: the figure box of dog_sleep", () => {
  it("has a FIGURE_BOXES row that is the measured box of the file", async () => {
    const { FIGURE_BOXES } = await placementApi();
    expect(FIGURE_BOXES.dog_sleep, "FIGURE_BOXES.dog_sleep").toBeDefined();
    expect(FIGURE_BOXES.dog_sleep).toEqual(measuredBox());
  });
});

describe("AC 2: the placement row of dog_sleep", () => {
  it("has one row, in cabin only, 930, 800, 0.85, no flip, the scale of the huddle", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.dog_sleep, SCENE).toEqual(ROW);
    expect(PLACEMENTS[SCENE]?.dog_sleep?.flip).toBeFalsy();
    expect(PLACEMENTS[SCENE]?.dog_sleep?.scale).toBe(PLACEMENTS[SCENE]?.family_huddle?.scale);
    for (const [scene, rows] of Object.entries(PLACEMENTS))
      if (scene !== SCENE) expect(rows.dog_sleep, scene).toBeUndefined();
  });

  it("the box rule: left, right, lowest edge (809) and the ground (D56, D57)", async () => {
    const { PLACEMENTS } = await placementApi();
    const p = PLACEMENTS[SCENE]?.dog_sleep;
    expect(p, SCENE).toBeDefined();
    const r = await dogRect(p!);
    expect(r.x0).toBeGreaterThanOrEqual(CORE.left);
    expect(r.x1).toBeLessThanOrEqual(CORE.right);
    expect(r.y1).toBeLessThanOrEqual(DOG_SLEEP_LIMIT.bottom);
    expect(p!.y).toBeGreaterThanOrEqual(GROUND[SCENE]!);
    // 740 is the ground; he lies at 800, a little in front of the huddle (772)
    expect(p!.y).toBeGreaterThan(772);
  });

  it("the rectangle overlaps no focal box of the cabin", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.dog_sleep, SCENE).toBeDefined();
    const r = await dogRect(PLACEMENTS[SCENE]!.dog_sleep!);
    FOCAL[SCENE]!.forEach((f, i) => expect(overlaps(r, f), "focal " + i).toBe(false));
  });

  it("the rectangle meets none of the huddle's three faces (control: y 785 does)", async () => {
    const { PLACEMENTS } = await placementApi();
    const huddle = PLACEMENTS[SCENE]!.family_huddle!;
    const faces = Object.entries(FACE_BOXES.family_huddle!).map(
      ([who, f]) => [who, figureRect(f, huddle)] as const,
    );
    expect(faces.map(([who]) => who).sort()).toEqual(["dani", "lili", "mira"]);
    // the control uses the measured box, so it holds even before the row exists
    const control = figureRect(measuredBox(), { ...ROW, y: 785 });
    expect(overlaps(control, faces.find(([who]) => who === "dani")![1])).toBe(true);
    expect(PLACEMENTS[SCENE]?.dog_sleep, SCENE).toBeDefined();
    const r = await dogRect(PLACEMENTS[SCENE]!.dog_sleep!);
    for (const [who, face] of faces) expect(overlaps(r, face), who).toBe(false);
  });

  it("he lies at Dani's end: right of the huddle, in front of the door", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.dog_sleep, SCENE).toBeDefined();
    const r = await dogRect(PLACEMENTS[SCENE]!.dog_sleep!);
    expect((r.x0 + r.x1) / 2).toBeGreaterThan(PLACEMENTS[SCENE]!.family_huddle!.x);
    expect(r.x1).toBeGreaterThan(890);
    expect(r.x0).toBeLessThan(1066);
    expect(overlaps(r, { x0: 890, x1: 1066, y0: 0, y1: 1200 })).toBe(true);
  });

  it("the rows of the huddle and of the standing family in cabin did not move", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS[SCENE]?.mira).toEqual({ x: 860, y: 754, scale: 0.85 });
    expect(PLACEMENTS[SCENE]?.lili).toEqual({ x: 748, y: 764, scale: 0.85 });
    expect(PLACEMENTS[SCENE]?.dani).toEqual({ x: 964, y: 764, scale: 0.85 });
    expect(PLACEMENTS[SCENE]?.family_huddle).toEqual({ x: 856, y: 772, scale: 0.85 });
  });
});

describe("AC 2: his own box limit (plan section 3)", () => {
  const limits = (): Record<string, Record<string, Record<string, number>>> | undefined =>
    (
      rules as unknown as {
        CAST_BOX_LIMITS?: Record<string, Record<string, Record<string, number>>>;
      }
    ).CAST_BOX_LIMITS;

  it("CAST_BOX_LIMITS.cabin.family_huddle is 826, 901, 861 and 809, then 839 and 791", () => {
    expect(limits()?.cabin?.family_huddle).toEqual({
      "360x640": 826,
      "360x800": 901,
      "1280x720": 861,
      "1600x720": 809,
      "640x360": 839,
      "800x360": 791,
    });
  });

  it("BOX_LIMITS.cabin: only the two sideways limits are re-measured", () => {
    expect(rules.BOX_LIMITS.cabin).toEqual({
      "360x640": 781,
      "360x800": 865,
      "1280x720": 831,
      "1600x720": 785,
      "640x360": 839,
      "800x360": 791,
    });
  });
});

describe("AC 1: the sleeping Patch is drawn on top of the huddle", () => {
  it("the file is one of the character files of the build", () => {
    expect(FIGURE_FILES.has("dog_sleep" as CastId)).toBe(true);
  });

  it("with the file: the huddle, then Patch, in all three looks, at their rows", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    for (const look of LOOK_NAMES) {
      const plan = figurePlan(SCENE, shown(NIGHT, look), FIGURE_FILES);
      expect(plan.map((q) => [q.entry, q.file, q.look])).toEqual([
        ["family_huddle", "family_huddle", look],
        ["dog_sleep", "dog_sleep", look],
      ]);
      expect(plan.map((q) => q.place)).toEqual([PLACEMENTS[SCENE]?.family_huddle, ROW]);
    }
  });

  it("standing family to supper: huddle and the sleeping Patch at 1, no sitting dog", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(STANDING, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    // #104: the sitting Patch stands with the trio before supper
    expect(
      r
        .last()
        .map((f) => f.spec.file)
        .sort(),
    ).toEqual(["dani", "dog", "lili", "mira"]);
    const sitting = r.created.find((a) => a.spec.file === "dog")!;
    r.d.want(SCENE, shown(NIGHT, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(files(r.last())).toEqual([
      ["dog_sleep", 1],
      ["family_huddle", 1],
    ]);
    expect(r.last().find((f) => f.spec.file === "dog_sleep")?.spec.place).toEqual(ROW);
    // after the fade only the sleeping Patch is there: the sitting one is gone and released
    expect(r.last().some((f) => f.spec.file === "dog")).toBe(false);
    expect(r.visible()).not.toContain(sitting);
    expect(r.loads.filter((s) => s.file === "dog")).toHaveLength(1);
    expect(r.violations).toEqual([]);
  });

  it("the next morning: the standing family is back with the sitting Patch only", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(NIGHT, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(files(r.last())).toEqual([
      ["dog_sleep", 1],
      ["family_huddle", 1],
    ]);
    r.d.want(SCENE, shown(STANDING, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(files(r.last())).toEqual([
      ["dani", 1],
      ["dog", 1],
      ["lili", 1],
      ["mira", 1],
    ]);
    expect(r.visible().some((a) => a.spec.file === "dog_sleep")).toBe(false);
    expect(r.violations).toEqual([]);
  });

  it("only Patch joins the huddle: the family stays at 1 and is not loaded again", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(HUDDLE, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const huddle = r.created.find((a) => a.spec.file === "family_huddle")!;
    const from = r.frames.length;
    r.d.want(SCENE, shown(NIGHT, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.series(huddle, from).every((a) => a === 1)).toBe(true);
    expect(r.loads.filter((s) => s.file === "family_huddle")).toHaveLength(1);
    expect(r.loads.filter((s) => s.file === "dog_sleep")).toHaveLength(1);
    const dog = r.created.find((a) => a.spec.file === "dog_sleep");
    expect(dog, "Patch was loaded").toBeDefined();
    const up = r.series(dog!, from);
    expect(up.length).toBeGreaterThan(2);
    for (let i = 1; i < up.length; i++) expect(up[i]!).toBeGreaterThanOrEqual(up[i - 1]!);
    expect(files(r.last())).toEqual([
      ["dog_sleep", 1],
      ["family_huddle", 1],
    ]);
    expect(r.violations).toEqual([]);
  });
});

describe("AC 5 and 6: failed loads and a missing file", () => {
  it("his load fails: the huddle ends at 1, one load, a warning, no error", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["dog_sleep"] });
    r.d.want(SCENE, shown(HUDDLE, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const huddle = r.created.find((a) => a.spec.file === "family_huddle")!;
    const from = r.frames.length;
    expect(() => r.d.want(SCENE, shown(NIGHT, "worn"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.series(huddle, from).every((a) => a === 1)).toBe(true);
    expect(files(r.last())).toEqual([["family_huddle", 1]]);
    expect(r.loads.filter((s) => s.file === "dog_sleep")).toHaveLength(1);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("the huddle's load fails: the standing trio and Patch show (#103 AC 21)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["family_huddle"] });
    expect(() => r.d.want(SCENE, shown(NIGHT, "mended"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    expect(files(r.last())).toEqual([
      ["dani", 1],
      ["dog_sleep", 1],
      ["lili", 1],
      ["mira", 1],
    ]);
    for (const f of r.last()) expect(f.spec.look).toBe("mended");
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("without his file: only the huddle, no message", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const without = new Set<CastId>([...FIGURE_FILES].filter((f) => f !== "dog_sleep"));
    const r = await figureRig({ files: without });
    r.d.want(SCENE, shown(NIGHT, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(files(r.last())).toEqual([["family_huddle", 1]]);
    expect(r.loads.some((s) => s.file === "dog_sleep")).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });

  it("the huddle alone never loads dog_sleep", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want(SCENE, shown(HUDDLE, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.loads.map((s) => s.file)).toEqual(["family_huddle"]);
  });
});
