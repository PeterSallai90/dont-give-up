import { describe, expect, it } from "vitest";
import {
  failed,
  hopeReport,
  judgeSet,
  runHopeSets,
  summaryOf,
  switchTasks,
  type GpuCounts,
  type HopeRun,
  type HopeSet,
  type SetResult,
  type Verdict,
} from "../tools/art/hope-gate";
import { loadsOf, type LoadSample } from "../tools/art/scene-metrics";

// #76 AC 30 and 32: the judging of scene-measure.ts --hope-sets, on made-up measurements.

const set: HopeSet = {
  name: "s1",
  lang: "hu",
  scenes: ["cabin"],
  choose: [],
  motion: false,
  bright: true,
};

const load = (o: Partial<LoadSample> = {}): LoadSample => ({
  run: 0,
  build: "new",
  name: "cabin",
  decode: 20,
  draw: 5,
  t0: 1000,
  end: 1030,
  task: null,
  ...o,
});

const gpu = (textures: number): GpuCounts => {
  const use = { textures, textureBytes: textures * 100, buffers: 1, bufferBytes: 1 };
  return { rest: use, max: use };
};

const walk = (build: string, o: Partial<HopeRun> = {}): HopeRun => ({
  gpu: gpu(2),
  build,
  run: 0,
  seen: ["cabin"],
  bands: [["cabin", "bright"]],
  samples: [load({ build })],
  longtasks: [],
  ...o,
});

describe("tasks of a switch", () => {
  const mira = load({ name: "mira", t0: 1100, end: 1150 });
  const w = walk("new", {
    samples: [load(), mira],
    longtasks: [
      [1010, 52],
      [1110, 90],
    ],
  });

  it("leaves out a task that overlaps a family load and keeps the next longest", () => {
    const own = loadsOf(w.samples)[0];
    expect(own && switchTasks(w, own)).toEqual({ own: 52, family: 90 });
  });

  it("lists the family task under D58 and does not count it", () => {
    const calm = { ...w, longtasks: [[1110, 90]] as [number, number][] };
    expect(judgeSet(set, [calm]).task).toEqual([]);
    expect(hopeReport(set, [calm])).toContain("D58");
  });
});

describe("a task that the picture shares with a family load", () => {
  it("is the picture's own, though the family load starts in it", () => {
    const mira = load({ name: "mira", t0: 1110, end: 1150 });
    const w = walk("new", { samples: [load(), mira], longtasks: [[1025, 90]] });
    const own = loadsOf(w.samples)[0];
    expect(own && switchTasks(w, own)).toEqual({ own: 90, family: 0 });
    expect(judgeSet(set, [w]).task).toHaveLength(1);
  });
});

describe("family tasks in the summary", () => {
  it("stand beside develop's for the same load, without failing the run", () => {
    const mira = load({ name: "mira", t0: 1100, end: 1150 });
    const of = (build: string, ms: number): HopeRun =>
      walk(build, { samples: [load({ build }), mira], longtasks: [[1110, ms]] });
    const v = judgeSet(set, [of("base", 60), of("new", 120)]);
    expect(summaryOf(v)).toMatch(
      /D58[\s\S]*cabin \(load 1\): family task 120\.0 ms \(develop: family 60\.0 ms/u,
    );
    expect(failed(v)).toBe(false);
  });
});

describe("a task against develop's", () => {
  const judged = (base: number[], branch: number): Verdict =>
    judgeSet(set, [
      ...base.map((ms, run) => walk("base", { run, longtasks: ms ? [[1010, ms]] : [] })),
      walk("new", { longtasks: [[1010, branch]] }),
    ]);

  it("is an old miss when two develop walks show it, and is still printed", () => {
    const v = judged([52, 51, 0, 0, 0], 53);
    expect(v.task).toEqual([]);
    expect(v.old).toHaveLength(1);
    expect(summaryOf(v)).toMatch(/OLD MISSES[\s\S]*53\.0 ms[\s\S]*in 2 of 5 walks/u);
  });

  it("is a miss when only one develop walk shows it", () => {
    const v = judged([52, 0, 0, 0, 0], 53);
    expect(v.old).toEqual([]);
    expect(v.task).toEqual([expect.stringContaining("in 1 of 5 walks")]);
  });

  it.each([
    [[0, 0], 53],
    [[52, 52], 120],
  ])("is a miss when develop has %j and the branch %d ms", (base, branch) => {
    expect(judged(base, branch).task).toHaveLength(1);
  });

  it("compares a second load only with develop's second load", () => {
    const again = load({ t0: 5000, end: 5030 });
    const v = judgeSet(set, [
      walk("base", { longtasks: [[1010, 52]] }),
      walk("base", { run: 1, longtasks: [[1010, 52]] }),
      walk("new", { samples: [load(), again], longtasks: [[5010, 52]] }),
    ]);
    expect(v.task).toEqual([expect.stringContaining("(load 2)")]);
  });
});

describe("texture memory against develop's", () => {
  const judged = (base: number, branch: number): Verdict =>
    judgeSet(set, [walk("base", { gpu: gpu(base) }), walk("new", { gpu: gpu(branch) })]);

  it("more than develop fails the run under a heading of its own", () => {
    const v = judged(1, 2);
    expect(v.memory).toHaveLength(2);
    expect(failed(v)).toBe(true);
    expect(summaryOf(v)).toMatch(/MORE TEXTURE MEMORY[\s\S]*not proof of a fault/u);
  });

  it("the same as develop is fine", () => {
    expect(failed(judged(2, 2))).toBe(false);
  });

  it.each(["base", "new"])("%s without GPU counts is not measured as planned", (build) => {
    const runs = ["base", "new"].map((b) => {
      const w = walk(b);
      if (b === build) delete w.gpu;
      return w;
    });
    expect(judgeSet(set, runs).invalid).toEqual(["s1: no GPU counts for " + build]);
  });

  it("does not stop the later sets", async () => {
    let walked = 0;
    const v = await runHopeSets(
      [set, set, set],
      async (_s, runs) => {
        walked++;
        runs.push(walk("base", { gpu: gpu(1) }), walk("new"));
      },
      async () => undefined,
      () => undefined,
    );
    expect(walked).toBe(3);
    expect(failed(v)).toBe(true);
  });
});

describe("load misses follow D64", () => {
  const part = (n: number, decode: number, draw: number): LoadSample =>
    load({ name: "wood_path", decode, draw, part: { part: n, of: 2 } });
  const two = { ...set, scenes: ["wood_path"] };

  it("the last part carries both draws", () => {
    const w = walk("new", { seen: ["wood_path"], samples: [part(1, 30, 30), part(2, 15, 10)] });
    expect(judgeSet(two, [w]).load).toEqual([expect.stringContaining("wood_path 2/2 load 55.0")]);
  });
});

describe("the report", () => {
  it("prints the second load of a walk", () => {
    const again = load({ decode: 33, draw: 8, t0: 5000, end: 5041 });
    const text = hopeReport(set, [walk("new", { samples: [load(), again] })]);
    expect(text).toMatch(/load 2 of a picture[\s\S]*41\.0/u);
  });

  it("compares the texture counts with develop", () => {
    const text = hopeReport(set, [walk("base", { gpu: gpu(2) }), walk("new", { gpu: gpu(3) })]);
    expect(text).toContain("at the end, textures: develop 2, branch 3 (MORE than develop)");
  });
});

describe("running the sets", () => {
  const sets = ["a", "b", "c"].map((name) => ({ ...set, name }));

  async function run(
    walkSet: (s: HopeSet, runs: HopeRun[]) => Promise<void>,
  ): Promise<{ v: Verdict; last: readonly SetResult[] }> {
    const saved: (readonly SetResult[])[] = [];
    const v = await runHopeSets(
      sets,
      walkSet,
      async (r) => void saved.push([...r]),
      () => undefined,
    );
    return { v, last: saved.at(-1) ?? [] };
  }

  it("a picture at the wrong band is reported and the other sets still run", async () => {
    const { v, last } = await run(async (s, runs) => {
      runs.push(walk("base"), walk("new", s.name === "b" ? { bands: [["cabin", "low"]] } : {}));
    });
    expect(last.map((r) => r.set)).toEqual(["a", "b", "c"]);
    expect(v.invalid).toEqual([expect.stringContaining("decoded at low")]);
  });

  it("a walk that breaks keeps the finished walks and sets", async () => {
    const { v, last } = await run(async (s, runs) => {
      runs.push(walk("base"), walk("new"));
      if (s.name === "b") throw new Error("the browser closed");
    });
    expect(last.map((r) => r.runs.length)).toEqual([2, 2, 2]);
    expect(v.invalid).toEqual(["b: the browser closed"]);
  });

  it("only a load miss of the first set stops the run", async () => {
    const slow = await run(async (_s, runs) => {
      runs.push(walk("base"), walk("new", { samples: [load({ decode: 60 })] }));
    });
    expect(slow.last).toHaveLength(1);
    const task = await run(async (_s, runs) => {
      runs.push(walk("base"), walk("new", { longtasks: [[1010, 70]] }));
    });
    expect(task.last).toHaveLength(3);
    expect(task.v.task).toHaveLength(3);
  });
});
