import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FILES,
  inCastOrder,
  planApi,
  placementApi,
  shown,
  TRIO,
  type CastId,
} from "./helpers/figure-api";

// #107 AC 2 and 4: which pictures to draw for a cast (src/game/figure-plan.ts), with the real
// placement data; the paint order is in tests/figure-plan-order.test.ts (mocked scenes), so the
// cases here compare in cast order. The cases that need a pose file and a pose placement are in
// tests/figure-plan-poses.test.ts (they add rows to the placement data).

afterEach(() => vi.restoreAllMocks());

describe("AC 4: standIns", () => {
  it("a pose falls back to the standing figures of its characters", async () => {
    const { standIns } = await planApi();
    expect([...standIns("family_huddle")]).toEqual(["mira", "lili", "dani"]);
    expect([...standIns("family_walk")]).toEqual(["mira", "lili", "dani"]);
    expect([...standIns("lili_tag")]).toEqual(["lili"]);
    expect([...standIns("lili_reading")]).toEqual(["lili"]);
    expect([...standIns("mira_basket")]).toEqual(["mira"]);
  });

  it("Patch has no stand-in: dog and dog_sleep give nothing", async () => {
    const { standIns } = await planApi();
    expect([...standIns("dog")]).toEqual([]);
    expect([...standIns("dog_sleep")]).toEqual([]);
  });
});

describe("AC 2: figurePlan with the standing figures", () => {
  it("the trio in the cabin: three figures in tag order, in the look of the cast", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    const plan = inCastOrder(figurePlan("cabin", shown(TRIO, "mended"), FILES));
    expect(plan.map((p) => [p.entry, p.file, p.look])).toEqual([
      ["mira", "mira", "mended"],
      ["lili", "lili", "mended"],
      ["dani", "dani", "mended"],
    ]);
    for (const p of plan) expect(p.place).toEqual(PLACEMENTS.cabin?.[p.entry]);
  });

  it("each scene of the table gives its own placement to the same figure", async () => {
    const { figurePlan } = await planApi();
    const { PLACEMENTS } = await placementApi();
    for (const scene of ["cabin", "cart_camp", "wood_path", "manor_gate"]) {
      const plan = inCastOrder(figurePlan(scene, shown(TRIO), FILES));
      expect(plan, scene).toHaveLength(3);
      for (const p of plan) expect(p.place, scene).toEqual(PLACEMENTS[scene]?.[p.entry]);
    }
    expect(figurePlan("cabin_loft", shown(["lili"]), FILES).map((p) => p.entry)).toEqual(["lili"]);
    expect(figurePlan("wood_clearing", shown(["mira"]), FILES).map((p) => p.entry)).toEqual([
      "mira",
    ]);
  });

  it(
    "the family poses without a file or " + "placement show the standing trio of the scene",
    async () => {
      const { figurePlan } = await planApi();
      const { PLACEMENTS } = await placementApi();
      for (const entry of ["family_huddle", "family_walk"] as const) {
        const plan = inCastOrder(figurePlan("cabin", shown([entry], "gaunt"), FILES));
        expect(
          plan.map((p) => [p.entry, p.file, p.look]),
          entry,
        ).toEqual([
          ["mira", "mira", "gaunt"],
          ["lili", "lili", "gaunt"],
          ["dani", "dani", "gaunt"],
        ]);
        for (const p of plan) expect(p.place).toEqual(PLACEMENTS.cabin?.[p.entry]);
      }
    },
  );

  it("the poses of one character show that character standing", async () => {
    const { figurePlan } = await planApi();
    expect(figurePlan("cabin_loft", shown(["lili_reading"]), FILES).map((p) => p.file)).toEqual([
      "lili",
    ]);
    expect(figurePlan("wood_clearing", shown(["mira_basket"]), FILES).map((p) => p.file)).toEqual([
      "mira",
    ]);
  });

  it("the plan is a new array each time and never changes the files it was given", async () => {
    const { figurePlan } = await planApi();
    const files = new Set<CastId>(FILES);
    const a = figurePlan("cabin", shown(TRIO), files);
    const b = figurePlan("cabin", shown(TRIO), files);
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
    expect([...files].sort()).toEqual([...FILES].sort());
  });
});

describe("AC 4: nothing to draw, and nothing to complain about", () => {
  it("no scene, no cast and an unknown scene give no figure and no error", async () => {
    const { figurePlan } = await planApi();
    expect(figurePlan(undefined, shown(TRIO), FILES)).toEqual([]);
    expect(figurePlan("cabin", undefined, FILES)).toEqual([]);
    expect(figurePlan("cabin", shown([]), FILES)).toEqual([]);
    expect(figurePlan("not_a_scene", shown(TRIO), FILES)).toEqual([]);
  });

  it("dog and dog_sleep: skipped without a file or a row, silently", async () => {
    const { figurePlan } = await planApi();
    const spies = (["log", "info", "warn", "error"] as const).map((k) =>
      vi.spyOn(console, k).mockImplementation(() => undefined),
    );
    const noDog = new Set<CastId>(["mira", "lili", "dani"]);
    const withSleep = new Set<CastId>([...FILES, "dog_sleep"]);
    // without a file the entry is skipped and the trio stays
    expect(
      inCastOrder(figurePlan("cabin", shown([...TRIO, "dog"]), noDog)).map((p) => p.entry),
    ).toEqual(["mira", "lili", "dani"]);
    expect(
      inCastOrder(figurePlan("cabin", shown([...TRIO, "dog_sleep"]), FILES)).map((p) => p.entry),
    ).toEqual(["mira", "lili", "dani"]);
    expect(figurePlan("cabin", shown(["dog"]), noDog)).toEqual([]);
    expect(figurePlan("cabin", shown(["dog_sleep"]), FILES)).toEqual([]);
    // with a file and a row (#104, #114) he is drawn, and only once
    for (const [scene, dog, files] of [
      ["cabin", "dog", FILES],
      ["cart_camp", "dog", FILES],
      ["wood_path", "dog", FILES],
      ["manor_gate", "dog", FILES],
      ["cabin", "dog_sleep", withSleep],
    ] as const) {
      const plan = figurePlan(scene, shown([...TRIO, dog]), files);
      expect(
        plan.filter((p) => p.entry === dog).map((p) => p.file),
        scene + dog,
      ).toEqual([dog]);
    }
    // in a scene without a row (the loft and the clearing) he is skipped, with the file
    for (const scene of ["cabin_loft", "wood_clearing"]) {
      for (const dog of ["dog", "dog_sleep"] as const) {
        const plan = figurePlan(scene, shown(["mira", "lili", dog]), withSleep);
        expect(
          plan.map((p) => p.file),
          scene + dog,
        ).not.toContain(dog);
      }
    }
    expect(figurePlan("not_a_scene", shown(["dog"]), FILES)).toEqual([]);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("a cast with an unknown id shows the known entries and does not throw", async () => {
    const { figurePlan } = await planApi();
    const cast = ["mira", "wizard", "dani"] as unknown as readonly CastId[];
    expect(() => figurePlan("cabin", shown(cast), FILES)).not.toThrow();
    expect(inCastOrder(figurePlan("cabin", shown(cast), FILES)).map((p) => p.entry)).toEqual([
      "mira",
      "dani",
    ]);
  });

  it("a standing figure whose own file is missing is skipped, the others stay", async () => {
    const { figurePlan } = await planApi();
    const files = new Set<CastId>(["mira", "lili"]);
    expect(inCastOrder(figurePlan("cabin", shown(TRIO), files)).map((p) => p.entry)).toEqual([
      "mira",
      "lili",
    ]);
    expect(figurePlan("cabin", shown(TRIO), new Set())).toEqual([]);
  });

  it("a character that has no placement in a scene is not drawn there", async () => {
    const { figurePlan } = await planApi();
    // cabin_loft has Lili only, wood_clearing has Mira only (the first placement table)
    expect(figurePlan("cabin_loft", shown(TRIO), FILES).map((p) => p.entry)).toEqual(["lili"]);
    expect(figurePlan("wood_clearing", shown(TRIO), FILES).map((p) => p.entry)).toEqual(["mira"]);
  });
});
