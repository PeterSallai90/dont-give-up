import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sceneVariant } from "../src/game/scene-variant";
import {
  failed,
  hopeReport,
  judgeSet,
  patchLoad,
  runHopeSets,
  type HopeRun,
} from "../tools/art/hope-gate";
import { PATCH_SETS } from "../tools/art/scene-measure";
import {
  decodedPatches,
  longestFrame,
  optionLabel,
  patchesOf,
  type LoadSample,
} from "../tools/art/scene-metrics";

// #89 AC 2 and 8: the pure parts of scene-measure.ts --patch-sets. The walks themselves need a
// browser and are run by hand, never here.

const cabin = readFileSync("src/assets/scenes/cabin.svg", "utf8");
const [low, bright] = PATCH_SETS;
if (!low || !bright) throw new Error("two patch sets are planned");

describe("the patch sets", () => {
  it("are Stay then Patch, motion on, Hungarian, at low and at bright", () => {
    expect(PATCH_SETS.map((s) => [s.lang, s.motion, s.bright, s.patch])).toEqual([
      ["hu", true, false, true],
      ["hu", true, true, true],
    ]);
    const ink = readFileSync("story/hu/main.ink", "utf8");
    for (const knot of low.choose) expect(optionLabel(ink, knot), knot).not.toBe("");
  });
});

describe("decodedPatches reads what was decoded", () => {
  it("none in the file, the one group of a variant, null without patch groups", () => {
    expect(decodedPatches(cabin)).toEqual([]);
    expect(decodedPatches(sceneVariant(cabin, "low+patch_fair"))).toEqual(["fair"]);
    expect(decodedPatches("<svg></svg>")).toBeNull();
  });

  it("uses nothing from outside: the page gets it as text", () => {
    const made = new Function("return " + decodedPatches.toString())() as typeof decodedPatches;
    expect(made(cabin)).toEqual([]);
  });

  it("the parts of one load are one entry", () => {
    const part = (n: number): string => '<svg data-part="' + n + '/2">';
    expect(
      patchesOf([
        [part(1), []],
        [part(2), ["fair"]],
        ["<svg>", null],
        ["<svg>", []],
      ]),
    ).toEqual([
      [part(1), ["fair"]],
      ["<svg>", []],
    ]);
  });
});

it("longestFrame takes the frames that overlap the window", () => {
  const frames: [number, number][] = [
    [100, 90],
    [300, 150],
    [320, 20],
    [900, 400],
  ];
  expect(longestFrame(frames, 160, 450)).toBe(150);
  expect(longestFrame(frames, 1000, 1100)).toBe(0);
});

const load = (t0: number, end: number, o: Partial<LoadSample> = {}): LoadSample => ({
  run: 0,
  build: "new",
  name: "cabin",
  decode: 20,
  draw: 5,
  t0,
  end,
  task: null,
  request: t0 - 20,
  ...o,
});

const use = { textures: 2, textureBytes: 200, buffers: 1, bufferBytes: 1 };

const walk = (o: Partial<HopeRun> = {}): HopeRun => ({
  build: "new",
  run: 0,
  seen: ["cabin"],
  bands: [
    ["cabin", "low"],
    ["cabin", "low"],
  ],
  gpu: { rest: use, max: use },
  samples: [load(1000, 1030), load(5000, 5080)],
  longtasks: [],
  patches: [
    ["cabin", []],
    ["cabin", ["fair"]],
  ],
  timedFrames: [
    [4000, 300],
    [5200, 140],
  ],
  ...o,
});

const base = walk({ build: "base", samples: [load(1000, 1030, { build: "base" })] });

describe("the judging of a patch set", () => {
  it("passes: the second cabin load, its time and the longest frame round it", () => {
    expect(patchLoad(walk())).toEqual({ toDrawn: 100, frame: 140 });
    const v = judgeSet(low, [base, walk()]);
    expect(failed(v)).toBe(false);
    expect(hopeReport(low, [base, walk()])).toContain("| 0 | 100.0 | 140.0 |");
  });

  it.each<[string, Partial<HopeRun>]>([
    ["made a second time", { samples: [load(1000, 1030)] }],
    [
      "exactly the fair patch",
      {
        patches: [
          ["cabin", []],
          ["cabin", ["good"]],
        ],
      },
    ],
    [
      "open hole",
      {
        patches: [
          ["cabin", ["fair"]],
          ["cabin", ["fair"]],
        ],
      },
    ],
    ["no request seen", { samples: [load(1000, 1030), load(5000, 5080, { request: 980 })] }],
    ["no frame recorded", { timedFrames: [] }],
  ])("is not measured as planned: %s", (why, o) => {
    expect(judgeSet(low, [base, walk(o)]).invalid).toEqual([expect.stringContaining(why)]);
  });

  it("a slow fade and a long frame are misses", () => {
    const v = judgeSet(low, [base, walk({ timedFrames: [[5400, 420]] })]);
    expect(v.task).toEqual([
      expect.stringContaining("over 500 ms"),
      expect.stringContaining("the owner decides"),
    ]);
  });

  it("a load task over 50 ms round the second load is a miss", () => {
    const v = judgeSet(low, [base, walk({ longtasks: [[5010, 60]] })]);
    expect(v.task).toEqual([expect.stringContaining("(load 2)")]);
  });

  it("the bright set wants bright pictures", () => {
    expect(judgeSet(bright, [base, walk()]).invalid.join()).toContain("decoded at low");
  });

  it("a load miss in set 1 does not stop set 2", async () => {
    let walked = 0;
    await runHopeSets(
      PATCH_SETS,
      async (_s, runs) => {
        walked++;
        runs.push(base, walk({ samples: [load(1000, 1030, { decode: 80 }), load(5000, 5080)] }));
      },
      async () => undefined,
      () => undefined,
    );
    expect(walked).toBe(2);
  });
});
