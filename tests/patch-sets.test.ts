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
const [low, bright, worst] = PATCH_SETS;
if (!low || !bright || !worst) throw new Error("three patch sets are planned");

describe("the patch sets", () => {
  it("are Stay then Patch at low and at bright, then the worst moment with the picker", () => {
    expect(PATCH_SETS.map((s) => [s.bright, s.choose.join(" "), s.patch, s.devBand])).toEqual([
      [false, "stay patch", { patch: "fair", band: "low" }, undefined],
      [true, "stay patch", { patch: "fair", band: "bright" }, undefined],
      [false, "stay fire patch", { patch: "good", band: "steady" }, "good"],
    ]);
    const ink = readFileSync("story/hu/main.ink", "utf8");
    for (const set of PATCH_SETS) {
      expect([set.lang, set.motion], set.name).toEqual(["hu", true]);
      for (const knot of set.choose) expect(optionLabel(ink, knot), knot).not.toBe("");
    }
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
    [1100, 130],
    [5200, 140],
  ],
  ...o,
});

const base = walk({ build: "base", samples: [load(1000, 1030, { build: "base" })] });

type Cabin = NonNullable<HopeRun["patches"]>;
const cabins = (first: string[], second: string[]): Cabin => [
  ["cabin", first],
  ["cabin", second],
];

/** A walk of set 3: the branch shows the good patch at steady, develop the same without it. */
const step = (build: string, o: Partial<HopeRun> = {}): HopeRun =>
  walk({
    build,
    bands: [
      ["cabin", "low"],
      ["cabin", "steady"],
    ],
    patches: cabins([], build === "new" ? ["good"] : []),
    ...o,
  });

describe("the judging of a patch set", () => {
  it("passes: the first pause as proof, then the second load and the longest frame", () => {
    expect(patchLoad(low, walk())).toEqual({ firstFrame: 130, toDrawn: 100, frame: 140 });
    const v = judgeSet(low, [base, walk()]);
    expect(failed(v)).toBe(false);
    const report = hopeReport(low, [base, walk()]);
    expect(report).toContain("| new | 0 | 130.0 | 100.0 | 140.0 |");
    expect(report).toContain("| base | 0 | no second cabin load | - | - |");
  });

  it.each<[string, Partial<HopeRun>]>([
    ["made a second time", { samples: [load(1000, 1030)] }],
    ["exactly the fair patch", { patches: cabins([], ["good"]) }],
    ["open hole", { patches: cabins(["fair"], ["fair"]) }],
    ["no request seen", { samples: [load(1000, 1030), load(5000, 5080, { request: 980 })] }],
    ["saw no pause", { timedFrames: [[5200, 140]] }],
    [
      "saw no pause",
      {
        timedFrames: [
          [1100, 12],
          [5200, 12],
        ],
      },
    ],
    ["no frame recorded", { timedFrames: [[1100, 130]] }],
  ])("is not measured as planned: %s", (why, o) => {
    expect(judgeSet(low, [base, walk(o)]).invalid).toEqual([expect.stringContaining(why)]);
  });

  it("set 3 reports develop's frame at the same step beside the branch's", () => {
    const runs = [step("base"), step("new")];
    expect(failed(judgeSet(worst, runs))).toBe(false);
    expect(hopeReport(worst, runs)).toContain("| base | 0 | 130.0 | 100.0 | 140.0 |");
  });

  it.each<[string, HopeRun[]]>([
    ["good patch at steady", [step("base"), step("new", { patches: cabins([], ["fair"]) })]],
    ["good patch at steady", [step("base"), walk({ patches: cabins([], ["good"]) })]],
    ["develop walk 0", [step("base", { samples: [load(1000, 1030)] }), step("new")]],
  ])("set 3 is not measured as planned: %s", (why, runs) => {
    expect(judgeSet(worst, runs).invalid.join("\n")).toContain(why);
  });

  it("a slow fade and a frame over 171 ms are misses that go to the owner", () => {
    const slow = walk({
      timedFrames: [
        [1100, 130],
        [5400, 420],
      ],
    });
    expect(judgeSet(low, [base, slow]).task).toEqual([
      expect.stringContaining("over 500 ms"),
      expect.stringContaining("GOES TO THE OWNER"),
    ]);
  });

  it("a load task over 50 ms is a miss, also when develop has it", () => {
    const long = { longtasks: [[5010, 60]] as [number, number][] };
    expect(judgeSet(low, [base, walk(long)]).task).toEqual([expect.stringContaining("(load 2)")]);
    const both = [step("base", long), step("base", { ...long, run: 1 }), step("new", long)];
    const v = judgeSet(worst, both);
    expect([v.old, v.task.length]).toEqual([[], 1]);
  });

  it("the bright set wants bright pictures", () => {
    expect(judgeSet(bright, [base, walk()]).invalid.join()).toContain("decoded at low");
  });

  it("a load miss in set 1 does not stop the later sets", async () => {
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
    expect(walked).toBe(3);
  });
});
