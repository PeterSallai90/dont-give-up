/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyLook, drawnMask, groupBox } from "../tools/art/lib";
import { FACE_BOXES } from "../src/dev/variants-model";
import { FIGURE_FILES } from "../src/render/figure-files";
import { figureRig } from "./helpers/figure-rig";
import {
  castLookApi,
  EMPTY,
  micro,
  placementApi,
  planApi,
  shown,
  VARS,
  type Box,
  type CastId,
  type Placement,
  type VarLine,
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

// #104: the sitting Patch (dog.svg, the existing art) in the pictures: his figure box, his four
// placement rows (cabin, cart_camp, wood_path, manor_gate), the box rule of #103 AC 7, his head
// free of what is painted over him, the paint order, and how he joins, leaves and fails. The look
// stays the owner's judgment on the previews. The tags are in the story
// (tests/story-cast-*.test.ts)
// and the night Patch (dog_sleep) is in tests/figure-placement-dog.test.ts.

afterEach(() => vi.restoreAllMocks());

const POSE = readFileSync("src/assets/characters/dog.svg", "utf8");
const TRIO: CastId[] = ["mira", "lili", "dani"];
const WITH_TAG: CastId[] = ["mira", "lili_tag", "dani"];

/** The rows of the technical plan (section 3). The gate is smaller and not mirrored. */
const ROWS: Record<string, Placement> = {
  cabin: { x: 824, y: 774, scale: 0.85, flip: true },
  cart_camp: { x: 964, y: 884, scale: 0.95, flip: true },
  wood_path: { x: 994, y: 775, scale: 0.66, flip: true },
  manor_gate: { x: 595, y: 742, scale: 0.6 },
};
const SCENES = Object.keys(ROWS);
/** The casts the sitting Patch stands in, per scene (with or without the luggage tag). */
const CASTS: Record<string, CastId[][]> = {
  cabin: [[...TRIO, "dog"]],
  cart_camp: [
    [...TRIO, "dog"],
    [...WITH_TAG, "dog"],
  ],
  wood_path: [[...TRIO, "dog"]],
  manor_gate: [["family_walk", "dog"]],
};
const STEP = 1; // board px

/** The box of the file in all three looks, outlines included, rounded outwards. */
function measuredBox(): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const look of LOOK_NAMES)
    for (const id of topIds("dog")) {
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

async function row(scene: string): Promise<Placement> {
  const { PLACEMENTS } = await placementApi();
  const p = PLACEMENTS[scene]?.dog;
  expect(p, "PLACEMENTS." + scene + ".dog").toBeDefined();
  return p!;
}

async function dogRect(scene: string): Promise<ReturnType<typeof figureRect>> {
  const { FIGURE_BOXES } = await placementApi();
  expect(FIGURE_BOXES.dog, "FIGURE_BOXES.dog").toBeDefined();
  return figureRect(FIGURE_BOXES.dog!, await row(scene));
}

describe("AC 1: the figure box of the sitting Patch", () => {
  it("has a FIGURE_BOXES row that is the measured box of dog.svg", async () => {
    const { FIGURE_BOXES } = await placementApi();
    expect(FIGURE_BOXES.dog, "FIGURE_BOXES.dog").toBeDefined();
    expect(FIGURE_BOXES.dog).toEqual(measuredBox());
    expect(FIGURE_BOXES.dog).toEqual({ x: 697, y: 504, w: 287, h: 304 });
  });

  it("dog.svg is one of the character files of the build", () => {
    expect(FIGURE_FILES.has("dog")).toBe(true);
  });
});

describe("AC 1: the four placement rows of the sitting Patch", () => {
  it("are the rows of the plan, in cabin, cart_camp, wood_path and manor_gate only", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const scene of SCENES) expect(PLACEMENTS[scene]?.dog, scene).toEqual(ROWS[scene]);
    for (const [scene, rows] of Object.entries(PLACEMENTS))
      if (!SCENES.includes(scene)) expect(rows.dog, scene).toBeUndefined();
    expect(PLACEMENTS.cabin_loft?.dog).toBeUndefined();
    expect(PLACEMENTS.wood_clearing?.dog).toBeUndefined();
  });

  it("the cart row serves both casts: lili and lili_tag have the same one dog row", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS.cart_camp?.lili_tag).toBeDefined();
    expect(PLACEMENTS.cart_camp?.dog).toEqual(ROWS.cart_camp);
  });

  it("he sits mirrored in the three trio scenes, not at the gate", async () => {
    for (const scene of ["cabin", "cart_camp", "wood_path"])
      expect((await row(scene)).flip, scene).toBe(true);
    expect((await row("manor_gate")).flip).toBeFalsy();
  });

  it("his size is Mira's in cabin, cart_camp and wood_path, and smaller at the gate", async () => {
    const { PLACEMENTS } = await placementApi();
    for (const scene of ["cabin", "cart_camp", "wood_path"])
      expect((await row(scene)).scale, scene).toBe(PLACEMENTS[scene]!.mira!.scale);
    const gate = await row("manor_gate");
    expect(gate.scale).toBeLessThan(PLACEMENTS.manor_gate!.mira!.scale);
    expect(gate.scale).toBeLessThan(PLACEMENTS.manor_gate!.family_walk!.scale);
  });

  it("no row of the family, the huddle, the walk or the sleeping Patch moved", async () => {
    const { PLACEMENTS } = await placementApi();
    expect(PLACEMENTS.cabin?.mira).toEqual({ x: 860, y: 754, scale: 0.85 });
    expect(PLACEMENTS.cabin?.dani).toEqual({ x: 964, y: 764, scale: 0.85 });
    expect(PLACEMENTS.cabin?.dog_sleep).toEqual({ x: 930, y: 800, scale: 0.85 });
    expect(PLACEMENTS.cart_camp?.lili).toEqual({ x: 826, y: 892, scale: 0.95 });
    expect(PLACEMENTS.wood_path?.dani).toEqual({ x: 889, y: 779, scale: 0.66 });
    expect(PLACEMENTS.manor_gate?.family_walk).toEqual({ x: 800, y: 778, scale: 0.85 });
  });
});

describe("AC 1: the box rule of #103 AC 7 for every row (D56, D57)", () => {
  for (const scene of SCENES) {
    it(
      scene + ": inside the core, above the lowest edge and the top limit, on the ground",
      async () => {
        const p = await row(scene);
        const r = await dogRect(scene);
        expect(r.x0).toBeGreaterThanOrEqual(CORE.left);
        expect(r.x1).toBeLessThanOrEqual(rightLimit(scene));
        expect(r.y0).toBeGreaterThanOrEqual(CORE.top);
        expect(r.y0).toBeLessThan(LIMITS[scene]!.top);
        expect(r.y1).toBeLessThanOrEqual(LIMITS[scene]!.bottom);
        expect(p.y).toBeGreaterThanOrEqual(GROUND[scene]!);
      },
    );

    it(scene + ": his rectangle overlaps no focal box of the picture", async () => {
      const r = await dogRect(scene);
      FOCAL[scene]!.forEach((f, i) => expect(overlaps(r, f), "focal " + i).toBe(false));
    });
  }

  it("the control: the cabin row 3 px lower would pass the lowest edge", async () => {
    const { FIGURE_BOXES } = await placementApi();
    expect(FIGURE_BOXES.dog, "FIGURE_BOXES.dog").toBeDefined();
    const low = figureRect(FIGURE_BOXES.dog!, { ...ROWS.cabin!, y: ROWS.cabin!.y + 3 });
    expect(low.y1).toBeGreaterThan(LIMITS.cabin!.bottom);
  });

  it("figureRect mirrors a flipped figure around the sheet point 800", () => {
    const box = { x: 697, y: 504, w: 287, h: 304 };
    const plain = figureRect(box, { x: 800, y: 800, scale: 1 });
    const mirror = figureRect(box, { x: 800, y: 800, scale: 1, flip: true });
    expect(plain.x0).toBe(697);
    expect(mirror.x0).toBe(1600 - 984);
    expect(mirror.x1 - mirror.x0).toBe(plain.x1 - plain.x0);
    expect([mirror.y0, mirror.y1]).toEqual([plain.y0, plain.y1]);
  });
});

/** The faces of the figures of a cast at their rows, as board rectangles. */
async function facesOf(
  scene: string,
  cast: CastId[],
): Promise<[string, ReturnType<typeof figureRect>][]> {
  const { PLACEMENTS } = await placementApi();
  const out: [string, ReturnType<typeof figureRect>][] = [];
  for (const entry of cast) {
    const faces = (FACE_BOXES as Record<string, Record<string, Box>>)[entry];
    const place = PLACEMENTS[scene]?.[entry];
    if (!faces || !place || entry === "dog") continue;
    for (const [who, f] of Object.entries(faces))
      out.push([entry + " " + who, figureRect(f, place)]);
  }
  return out;
}

describe("AC 1: faces stay free", () => {
  for (const scene of SCENES)
    for (const cast of CASTS[scene]!) {
      it(scene + " (" + cast.join(" ") + "): no drawn part of Patch touches a face", async () => {
        const p = await row(scene);
        const faces = await facesOf(scene, cast);
        if (scene !== "manor_gate") expect(faces.length).toBeGreaterThanOrEqual(3);
        const parts = partBoxes("dog");
        expect(parts.length).toBeGreaterThan(5);
        for (const part of parts)
          for (const [who, face] of faces)
            expect(
              overlaps(figureRect(part.box, p), face),
              part.id + " (" + part.look + ") on " + who,
            ).toBe(false);
      });
    }
});

/** The board cells (STEP px) a drawn group of a file covers at a placement, flip included. */
function cells(svg: string, ids: string[], box: Box, p: Placement): Set<string> {
  const out = new Set<string>();
  const cell = STEP / p.scale; // sheet units
  const region = { x0: box.x - 1, y0: box.y - 1, x1: box.x + box.w + 1, y1: box.y + box.h + 1 };
  for (const id of ids) {
    const m = drawnMask(svg, id, region, cell);
    if (!m) continue;
    for (let j = 0; j < m.ny; j++)
      for (let i = 0; i < m.nx; i++) {
        if (!m.data[j * m.nx + i]) continue;
        const sx = m.x0 + (i + 0.5) * cell;
        const sy = m.y0 + (j + 0.5) * cell;
        const bx = p.flip ? p.x - (sx - 800) * p.scale : p.x + (sx - 800) * p.scale;
        const by = p.y + (sy - 800) * p.scale;
        out.add(Math.floor(bx / STEP) + "," + Math.floor(by / STEP));
      }
  }
  return out;
}

const HEAD = ["head", "ears_up", "ears_down"];

/** What is painted over Patch in each scene (the figures drawn after him, see the order test). */
const OVER: Record<string, string[]> = {
  manor_gate: ["family_walk"],
  cart_camp: ["lili", "lili_tag", "dani"],
  wood_path: ["lili", "dani"],
  cabin: [],
};

describe("AC 1: what is painted over him leaves his head free (all looks)", () => {
  for (const scene of SCENES)
    it(scene + ": the drawn head and ears share no area with the figures in front", async () => {
      const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
      const p = await row(scene);
      const head = cells(applyLook(POSE, "worn"), HEAD, FIGURE_BOXES.dog!, p);
      expect(head.size, "his head is drawn").toBeGreaterThan(500);
      for (const file of OVER[scene]!) {
        const place = PLACEMENTS[scene]?.[file as CastId];
        if (!place) continue;
        const text = readFileSync("src/assets/characters/" + file + ".svg", "utf8");
        const box = FIGURE_BOXES[file as CastId]!;
        for (const look of LOOK_NAMES) {
          const over = cells(applyLook(text, look), topIds(file), box, place);
          let shared = 0;
          for (const c of head) if (over.has(c)) shared++;
          expect(shared, file + " " + look + " over his head").toBe(0);
        }
      }
    });

  it("the control: at the gate, 618, 750, 0.85 the walk covers his head", async () => {
    const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
    expect(FIGURE_BOXES.dog, "FIGURE_BOXES.dog").toBeDefined();
    const bad: Placement = { x: 618, y: 750, scale: 0.85 };
    const head = cells(applyLook(POSE, "worn"), HEAD, FIGURE_BOXES.dog!, bad);
    const walk = readFileSync("src/assets/characters/family_walk.svg", "utf8");
    const over = cells(
      applyLook(walk, "worn"),
      topIds("family_walk"),
      FIGURE_BOXES.family_walk!,
      PLACEMENTS.manor_gate!.family_walk!,
    );
    let shared = 0;
    for (const c of head) if (over.has(c)) shared++;
    expect(shared).toBeGreaterThan(0);
  });
});

describe("AC 1: the paint order", () => {
  it("cabin: Patch is drawn last, in front of Mira and the children", async () => {
    const { figurePlan } = await planApi();
    const plan = figurePlan("cabin", shown([...TRIO, "dog"]), FIGURE_FILES);
    expect(plan.map((q) => q.file)).toHaveLength(4);
    expect(plan[plan.length - 1]!.file).toBe("dog");
  });

  for (const cast of [
    [...TRIO, "dog"],
    [...WITH_TAG, "dog"],
  ] as CastId[][])
    it("cart_camp (" + cast.join(" ") + "): before Lili and Dani", async () => {
      const { figurePlan } = await planApi();
      const files = figurePlan("cart_camp", shown(cast), FIGURE_FILES).map((q) => q.file);
      expect(files).toContain("dog");
      const at = files.indexOf("dog");
      for (const f of files.filter((x) => x.startsWith("lili") || x === "dani"))
        expect(at, f).toBeLessThan(files.indexOf(f));
    });

  it("wood_path: before the children", async () => {
    const { figurePlan } = await planApi();
    const files = figurePlan("wood_path", shown([...TRIO, "dog"]), FIGURE_FILES).map((q) => q.file);
    expect(files).toContain("dog");
    for (const f of ["lili", "dani"] as const)
      expect(files.indexOf("dog"), f).toBeLessThan(files.indexOf(f));
  });

  it("manor_gate: before the walk", async () => {
    const { figurePlan } = await planApi();
    const files = figurePlan("manor_gate", shown(["family_walk", "dog"]), FIGURE_FILES).map(
      (q) => q.file,
    );
    expect(files).toEqual(["dog", "family_walk"]);
  });

  it("the figure of an entry is drawn once and only in the scenes that have a row", async () => {
    const { figurePlan } = await planApi();
    for (const scene of ["cabin_loft", "wood_clearing"])
      expect(
        figurePlan(scene, shown(["mira", "lili", "dog"]), FIGURE_FILES).map((q) => q.file),
        scene,
      ).not.toContain("dog");
  });
});

const sceneFor = (scene: string): CastId[] => CASTS[scene]![0]!;
const familyOf = (cast: CastId[]): CastId[] => cast.filter((c) => c !== "dog");

describe("AC 4: Patch joins and leaves with the cast", () => {
  it("lili to lili_tag with Patch in both: he stays at 1, not loaded again", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want("cart_camp", shown([...TRIO, "dog"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const dog = r.created.find((a) => a.spec.file === "dog");
    expect(dog, "Patch was loaded").toBeDefined();
    expect(r.alphaOf(dog!)).toBe(1);
    const from = r.frames.length;
    r.d.want("cart_camp", shown([...WITH_TAG, "dog"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.series(dog!, from).every((a) => a === 1)).toBe(true);
    expect(r.loads.filter((s) => s.file === "dog")).toHaveLength(1);
    expect(r.loads.filter((s) => s.file === "lili_tag")).toHaveLength(1);
    expect(r.released).not.toContain(dog);
    expect(
      r
        .last()
        .map((f) => f.spec.file)
        .sort(),
    ).toEqual(["dani", "dog", "lili_tag", "mira"]);
    expect(r.last().find((f) => f.spec.file === "dog")?.spec.place).toEqual(ROWS.cart_camp);
    expect(r.violations).toEqual([]);
  });

  for (const scene of SCENES)
    it(scene + ": the next cast without dog: he is gone, the family stays at 1", async () => {
      const r = await figureRig({ files: FIGURE_FILES });
      const cast = sceneFor(scene);
      r.d.want(scene, shown(cast, "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.visible().some((a) => a.spec.file === "dog")).toBe(true);
      const family = r.visible().filter((a) => a.spec.file !== "dog");
      const from = r.frames.length;
      r.d.want(scene, shown(familyOf(cast), "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.visible().some((a) => a.spec.file === "dog")).toBe(false);
      expect(r.last().every((f) => f.spec.file !== "dog" || f.alpha === 0)).toBe(true);
      for (const a of family) expect(r.series(a, from).every((x) => x === 1)).toBe(true);
      expect(r.violations).toEqual([]);
    });

  it("a new scene: the old Patch is gone, the new one stands at the new row", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want("cabin", shown([...TRIO, "dog"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const old = r.created.find((a) => a.spec.file === "dog")!;
    r.d.want("wood_path", shown([...TRIO, "dog"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).not.toContain(old);
    const now = r.last().filter((f) => f.spec.file === "dog");
    expect(now).toHaveLength(1);
    expect(now[0]!.spec.place).toEqual(ROWS.wood_path);
    expect(now[0]!.alpha).toBe(1);
    expect(r.violations).toEqual([]);
    r.d.want("manor_gate", shown(["family_walk"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.visible().some((a) => a.spec.file === "dog")).toBe(false);
  });

  it("only Patch joins the trio: the family stays at 1 and is not loaded again", async () => {
    const r = await figureRig({ files: FIGURE_FILES });
    r.d.want("cabin", shown(TRIO, "mended"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const family = [...r.created];
    const from = r.frames.length;
    r.d.want("cabin", shown([...TRIO, "dog"], "mended"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    for (const a of family) expect(r.series(a, from).every((x) => x === 1)).toBe(true);
    expect(r.loads.map((s) => s.file).sort()).toEqual(["dani", "dog", "lili", "mira"]);
    const dog = r.created.find((a) => a.spec.file === "dog")!;
    const up = r.series(dog, from);
    expect(up.length).toBeGreaterThan(2);
    for (let i = 1; i < up.length; i++) expect(up[i]!).toBeGreaterThanOrEqual(up[i - 1]!);
    expect(up[up.length - 1]).toBe(1);
    expect(r.violations).toEqual([]);
  });
});

describe("AC 7: reduced motion: Patch comes and goes with the same cut as the others", () => {
  it("he appears at 1 at once and leaves at once, with no clock and no fade frame", async () => {
    const r = await figureRig({ files: FIGURE_FILES, reduced: true });
    r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
    await micro();
    const from = r.frames.length;
    r.d.want("cabin", shown([...TRIO, "dog"], "worn"), r.own(true));
    await micro();
    expect(r.clock.starts).toBe(0);
    const dog = r.created.find((a) => a.spec.file === "dog");
    expect(dog, "Patch was loaded").toBeDefined();
    expect(r.alphaOf(dog!)).toBe(1);
    expect(r.visible()).toHaveLength(4);
    r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
    await micro();
    expect(r.clock.starts).toBe(0);
    expect(r.visible()).toHaveLength(3);
    expect(r.visible()).not.toContain(dog);
    for (const fr of r.frames.slice(from))
      for (const f of fr.figures)
        expect(f.alpha === 1 || f.alpha === 0, "alpha " + f.alpha).toBe(true);
    expect(r.violations).toEqual([]);
  });
});

describe("AC 6: his file fails: Patch is skipped, the family never changes", () => {
  const casts: [string, CastId[], CastId[]][] = [
    ["cabin", TRIO, [...TRIO, "dog"]],
    ["cart_camp", TRIO, [...TRIO, "dog"]],
    ["cart_camp", WITH_TAG, [...WITH_TAG, "dog"]],
    ["wood_path", TRIO, [...TRIO, "dog"]],
    ["manor_gate", ["family_walk"], ["family_walk", "dog"]],
  ];
  for (const [scene, before, after] of casts)
    it(
      scene + " (" + before.join(" ") + "): family at 1, one load of dog, a warning, no error",
      async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
        const r = await figureRig({ files: FIGURE_FILES, fail: ["dog"] });
        r.d.want(scene, shown(before, "worn"), r.own(true));
        await micro();
        r.clock.run(r.FADE * 2);
        const family = [...r.created];
        const loaded = r.loads.length;
        const from = r.frames.length;
        expect(() => r.d.want(scene, shown(after, "worn"), r.own(true))).not.toThrow();
        await micro();
        r.clock.run(r.FADE * 2);
        for (const a of family) expect(r.series(a, from).every((x) => x === 1)).toBe(true);
        expect(r.loads.slice(loaded).map((s) => s.file)).toEqual(["dog"]);
        expect(r.last().map((f) => [f.spec.file, f.alpha])).toEqual(
          family.map((a) => [a.spec.file, 1]),
        );
        expect(err).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalled();
        expect(r.violations).toEqual([]);
      },
    );

  it("the whole cast with a failing dog in one go: the family shows, no error", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["dog"] });
    expect(() => r.d.want("cabin", shown([...TRIO, "dog"], "worn"), r.own(true))).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    expect(
      r
        .last()
        .map((f) => [f.spec.file, f.alpha])
        .sort(),
    ).toEqual([
      ["dani", 1],
      ["lili", 1],
      ["mira", 1],
    ]);
    expect(r.loads.filter((s) => s.file === "dog")).toHaveLength(1);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it("the walk fails at the gate: the standing trio and Patch show", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await figureRig({ files: FIGURE_FILES, fail: ["family_walk"] });
    expect(() =>
      r.d.want("manor_gate", shown(["family_walk", "dog"], "mended"), r.own(true)),
    ).not.toThrow();
    await micro();
    r.clock.run(r.FADE * 2);
    expect(
      r
        .last()
        .map((f) => [f.spec.file, f.alpha])
        .sort(),
    ).toEqual([
      ["dani", 1],
      ["dog", 1],
      ["lili", 1],
      ["mira", 1],
    ]);
    expect(r.last().find((f) => f.spec.file === "dog")?.spec.place).toEqual(ROWS.manor_gate);
    expect(err).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    expect(r.violations).toEqual([]);
  });

  it("without dog.svg in the build: the family shows, no load of dog, no message", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const without = new Set<CastId>([...FIGURE_FILES].filter((f) => f !== "dog"));
    const r = await figureRig({ files: without });
    r.d.want("cabin", shown([...TRIO, "dog"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(
      r
        .last()
        .map((f) => f.spec.file)
        .sort(),
    ).toEqual(["dani", "lili", "mira"]);
    expect(r.loads.some((s) => s.file === "dog")).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    expect(err).not.toHaveBeenCalled();
  });
});

describe("AC 2: a cast without dog never loads dog.svg", () => {
  for (const scene of SCENES)
    it(scene + ": the family alone loads no dog", async () => {
      const r = await figureRig({ files: FIGURE_FILES });
      r.d.want(scene, shown(familyOf(sceneFor(scene)), "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.loads.some((s) => s.file === "dog")).toBe(false);
      expect(r.last().some((f) => f.spec.file === "dog")).toBe(false);
    });
});

describe("AC 8: dog reaches the view only through the cast tag", () => {
  const line = (tags: string[], dog: string): VarLine => ({
    text: "A line.",
    tags,
    vars: { ...VARS.worn, dog },
  });

  it("the variables a line reports are the three look variables, not dog", async () => {
    const { LOOK_VARS } = await castLookApi();
    expect([...LOOK_VARS].sort()).toEqual(["hope", "trust", "warmth"]);
  });

  it("a line with dog 'ours' in its vars and no cast tag shows no Patch", async () => {
    const { heldForLines } = await castLookApi();
    const { held } = heldForLines([line([], "ours"), line(["scene: cabin"], "ours")], EMPTY);
    for (const h of held) expect(h.cast).toEqual([]);
    const trio = heldForLines([line(["scene: cabin", "cast: mira lili dani"], "ours")], EMPTY);
    expect(trio.end.cast).toEqual(TRIO);
  });

  it("Patch is in the held cast exactly when a tag names him", async () => {
    const { heldForLines } = await castLookApi();
    const tagged = heldForLines(
      [line(["scene: cabin", "cast: mira lili dani dog"], "none")],
      EMPTY,
    );
    expect(tagged.end.cast).toEqual([...TRIO, "dog"]);
    const later = heldForLines([line([], "ours")], tagged.end);
    expect(later.end.cast).toEqual([...TRIO, "dog"]);
    const plain = heldForLines([line(["cast: mira lili dani"], "ours")], tagged.end);
    expect(plain.end.cast).toEqual(TRIO);
  });

  it("no source file reads the ink variable dog (no getVariable, no variable list with it)", () => {
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = dir + "/" + name;
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith(".ts")) files.push(path);
      }
    };
    walk("src");
    expect(files.length).toBeGreaterThan(20);
    const bad: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      for (const [i, l] of text.split("\n").entries())
        if (
          /(getVariable|setVariable|variablesState|lineVars|LOOK_VARS)/.test(l) &&
          /["']dog["']/.test(l)
        )
          bad.push(file + ":" + (i + 1));
    }
    expect(bad).toEqual([]);
  });
});
