import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sceneVariant } from "../src/game/scene-variant";
import {
  failed,
  hopeReport,
  judgeSet,
  runHopeSets,
  type HopeRun,
  type HopeSet,
} from "../tools/art/hope-gate";
import { optionLabel, type LoadSample } from "../tools/art/scene-metrics";
import type { Band } from "../src/story/bands";
import { mod } from "./helpers/intro-api";
import type { HopeBand } from "./helpers/light";

// #166 AC 2 and 11: the pure parts of scene-measure.ts --fire-sets (plan section 4, amendment 1
// section 5). The walks need a browser and are run by hand, never here.
//
// The names the developer provides:
//   scene-measure.ts: FIRE_SETS: four HopeSets (CLI --fire-sets, --only-set 1|2|3|4), each with
//     fire: { fire, patch?, from, band, frameMs }  the measured change: the last cabin load shows
//       this patch and fire at band; before it the cabin was at from; frameMs is the frame limit
//     hope?: number  the start value of hope (set 4: 5), which brightServer takes as a parameter
//   scene-metrics.ts: decodedFires(svgText), like decodedPatches for detail_fire_*
//   HopeRun.fires: like HopeRun.patches; [] for a build without fire groups (develop)

interface FireSet extends HopeSet {
  fire: { fire: Band; patch?: Band; from: HopeBand; band: HopeBand; frameMs: number };
  hope?: number;
}
type FireRun = HopeRun & { fires?: [string, string[]][] };

const sets = async (): Promise<FireSet[]> => [
  ...(await mod<{ FIRE_SETS: readonly FireSet[] }>("tools/art/scene-measure.ts", ["FIRE_SETS"]))
    .FIRE_SETS,
];
const setAt = async (n: 1 | 2 | 3 | 4): Promise<FireSet> => {
  const s = (await sets())[n - 1];
  if (!s) throw new Error("no fire set " + n);
  return s;
};

describe("AC 11: the four fire sets", () => {
  it("are the fire alone at low and bright, then low to steady and steady to bright", async () => {
    const all = await sets();
    expect(all.map((s) => s.name.split(" ")[0])).toEqual(["1", "2", "3", "4"]);
    expect(all.map((s) => [s.fire.from, s.fire.band, s.fire.frameMs])).toEqual([
      ["low", "low", 171],
      ["bright", "bright", 171],
      ["low", "steady", 210],
      ["steady", "bright", 210],
    ]);
    expect(all.map((s) => s.choose.join(" "))).toEqual([
      "stay fire",
      "stay patch fire",
      "stay patch fire",
      "stay patch fire",
    ]);
    expect(all.map((s) => [s.bright, s.hope])).toEqual([
      [false, undefined],
      [true, undefined],
      [false, undefined],
      [false, 5],
    ]);
    const ink = readFileSync("story/hu/main.ink", "utf8");
    for (const s of all) {
      expect([s.lang, s.motion, s.scenes, s.until], s.name).toEqual([
        "hu",
        true,
        ["cabin"],
        "fire",
      ]);
      for (const knot of s.choose) expect(optionLabel(ink, knot), knot).not.toBe("");
    }
  });

  // #21: the fire is a real round now, so set 1 presses "fair" in the picker too.
  it("set 1 presses fair; sets 2 to 4 press one band, good or poor", async () => {
    const [one, ...rest] = await sets();
    expect([one?.devBand, one?.fire.fire, one?.fire.patch]).toEqual(["fair", "fair", undefined]);
    const band = rest[0]?.devBand;
    expect(["good", "poor"]).toContain(band);
    for (const s of rest)
      expect([s.devBand, s.fire.fire, s.fire.patch], s.name).toEqual([band, band, band]);
  });
});

const cabin = readFileSync("src/assets/scenes/cabin.svg", "utf8");

it("decodedFires reads what was decoded, and the page gets it as text", async () => {
  const { decodedFires } = await mod<{ decodedFires(svg: string): string[] | null }>(
    "tools/art/scene-metrics.ts",
    ["decodedFires"],
  );
  expect(decodedFires(cabin)).toEqual([]);
  expect(decodedFires(sceneVariant(cabin, "low+fire_good" as never))).toEqual(["good"]);
  expect(decodedFires("<svg></svg>")).toBeNull();
  const made = new Function("return " + decodedFires.toString())() as typeof decodedFires;
  expect(made(cabin)).toEqual([]);
});

// ---- walks ----

interface Load {
  band: HopeBand;
  patch?: Band | undefined;
  fire?: Band | undefined;
  frame?: number;
  draw?: number;
}
const use = { textures: 2, textureBytes: 200, buffers: 1, bufferBytes: 1 };
const AT = (i: number): number => 1000 + i * 4000;

function walk(build: "base" | "new", loads: Load[], o: Partial<FireRun> = {}): FireRun {
  const samples: LoadSample[] = loads.map((l, i) => ({
    run: 0,
    build,
    name: "cabin",
    decode: 20,
    draw: l.draw ?? 5,
    t0: AT(i),
    end: AT(i) + 40,
    task: null,
    request: AT(i) - 20,
  }));
  const list = (of: (l: Load) => Band | undefined): [string, string[]][] =>
    loads.map((l) => ["cabin", of(l) ? [of(l) as string] : []]);
  return {
    build,
    run: 0,
    seen: ["cabin"],
    bands: loads.map((l) => ["cabin", l.band]),
    gpu: { rest: use, max: use },
    samples,
    longtasks: [],
    patches: list((l) => l.patch),
    fires: build === "new" ? list((l) => l.fire) : [],
    timedFrames: loads.map((l, i) => [AT(i) + 100, l.frame ?? 130]),
    ...o,
  };
}

/** The cabin loads of the branch in a set: cold first, then the patch, then the fire. */
function loadsFor(n: 1 | 2 | 3 | 4): Load[] {
  if (n === 1) return [{ band: "low" }, { band: "low", fire: "fair" }];
  const [first, last] = (
    { 2: ["bright", "bright"], 3: ["low", "steady"], 4: ["steady", "bright"] } as const
  )[n];
  return [
    { band: first },
    { band: first, patch: "good" },
    { band: last, patch: "good", fire: "good" },
  ];
}
/** Develop has no fire: it makes the cabin again at the fire only when the band changes. */
const developFor = (n: 1 | 2 | 3 | 4): Load[] => {
  const own = loadsFor(n).map((l) => ({ ...l, fire: undefined }));
  return n <= 2 ? own.slice(0, -1) : own;
};
/** Sets built for "good"; a set that presses "poor" gets poor in the same places. */
const inBand = (s: FireSet, loads: Load[]): Load[] =>
  s.devBand === undefined || s.devBand === "fair"
    ? loads
    : loads.map((l) => ({
        ...l,
        ...(l.patch ? { patch: s.devBand } : {}),
        ...(l.fire ? { fire: s.devBand } : {}),
      }));
const pair = (s: FireSet, n: 1 | 2 | 3 | 4, branch: Load[] = loadsFor(n)): FireRun[] => [
  walk("base", inBand(s, developFor(n))),
  walk("new", inBand(s, branch)),
];
const withLast = (n: 1 | 2 | 3 | 4, over: Partial<Load>): Load[] =>
  loadsFor(n).map((l, i, a) => (i === a.length - 1 ? { ...l, ...over } : l));

const NUMBERS = [1, 2, 3, 4] as const;

describe("AC 11: the judging of a fire set", () => {
  it.each(NUMBERS)("set %d passes as planned", async (n) => {
    const s = await setAt(n);
    const v = judgeSet(s, pair(s, n));
    expect([v.invalid, v.load, v.task]).toEqual([[], [], []]);
    expect(failed(v)).toBe(false);
  });

  it.each<[string, 1 | 2 | 3 | 4, Load[]]>([
    ["no fire at the last load", 3, withLast(3, { fire: undefined })],
    ["another fire", 1, withLast(1, { fire: "good" })],
    ["the patch gone", 3, withLast(3, { patch: undefined })],
    ["the band did not change", 3, withLast(3, { band: "low" })],
    ["the band did not reach bright", 4, withLast(4, { band: "steady" })],
    ["the fire load is missing", 3, loadsFor(3).slice(0, -1)],
    ["a lit first load", 1, loadsFor(1).map((l) => ({ ...l, fire: "fair" }))],
  ])("is not measured as planned: %s", async (_, n, branch) => {
    const s = await setAt(n);
    expect(judgeSet(s, pair(s, n, branch)).invalid.length).toBeGreaterThan(0);
  });

  it.each(NUMBERS)("set %d: the last cabin load holds its own frame limit", async (n) => {
    const s = await setAt(n);
    const limit = n <= 2 ? 171 : 210;
    expect(judgeSet(s, pair(s, n, withLast(n, { frame: limit }))).task).toEqual([]);
    const over = judgeSet(s, pair(s, n, withLast(n, { frame: limit + 1 })));
    expect(over.task).toEqual([expect.stringContaining("GOES TO THE OWNER")]);
    expect(over.task[0]).toContain(String(limit));
    expect(failed(over)).toBe(true);
  });

  it("the patch step before the fire is not the measured change", async () => {
    const s = await setAt(3);
    const loads = loadsFor(3).map((l, i) => (i === 1 ? { ...l, frame: 400 } : l));
    expect(judgeSet(s, pair(s, 3, loads)).task).toEqual([]);
  });

  it("request to fade over 500 ms is a miss", async () => {
    const s = await setAt(3);
    const runs = pair(s, 3, withLast(3, { frame: 450 }));
    expect(judgeSet(s, runs).task.join()).toContain("over 500 ms");
  });

  describe("the first cabin load, with the redrawn cold stove, is judged on its own", () => {
    const slow = (n: 1 | 2 | 3 | 4, over: Partial<Load>): Load[] =>
      loadsFor(n).map((l, i) => (i === 0 ? { ...l, ...over } : l));

    it.each(NUMBERS)("set %d: decode plus draw of 50 ms or more is a miss", async (n) => {
      const s = await setAt(n);
      const v = judgeSet(s, pair(s, n, slow(n, { draw: 40 })));
      expect(v.load).toEqual([expect.stringContaining("cabin load")]);
    });

    it("a long task there is a miss, also when develop has it", async () => {
      const s = await setAt(3);
      const long = { longtasks: [[AT(0) + 10, 60]] as [number, number][] };
      const base = [0, 1].map((run) => walk("base", inBand(s, developFor(3)), { ...long, run }));
      const v = judgeSet(s, [...base, walk("new", inBand(s, loadsFor(3)), long)]);
      expect([v.old, v.task.length]).toEqual([[], 1]);
    });

    it("its longest frame has no limit and is printed beside develop's", async () => {
      const s = await setAt(3);
      const develop = developFor(3).map((l, i) => (i === 0 ? { ...l, frame: 125 } : l));
      const runs = [
        walk("base", inBand(s, develop)),
        walk("new", inBand(s, slow(3, { frame: 400 }))),
      ];
      expect(judgeSet(s, runs).task).toEqual([]);
      const own = hopeReport(s, runs)
        .split("\n")
        .filter((line) => line.startsWith("first cabin load"));
      expect(own.join(" ")).toContain("400.0");
      expect(own.join(" ")).toContain("125.0");
    });
  });

  it("a load miss in set 1 does not stop the later sets", async () => {
    let walked = 0;
    await runHopeSets(
      await sets(),
      (_s, runs: HopeRun[]) => {
        walked++;
        runs.push(walk("new", [{ band: "low", draw: 80 }]));
        return Promise.resolve();
      },
      () => Promise.resolve(),
      () => undefined,
    );
    expect(walked).toBe(4);
  });
});
