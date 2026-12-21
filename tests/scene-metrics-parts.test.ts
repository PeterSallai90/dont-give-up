import { describe, expect, it } from "vitest";
import {
  exitCodeOf,
  controlVerdict,
  inControlBand,
  loadCounted,
  loadCounts,
  loadsOf,
  meetsBudget,
  nextThrottle,
  numberOpt,
  parseCli,
  partOf,
  sceneStats,
  type CpuSample,
  type LoadSample,
  type SceneStats,
} from "../tools/art/scene-metrics";
import { MEASURE_DEFAULTS } from "../tools/art/scene-measure";

// #93: the rules of the measuring tool for pictures loaded in two parts, as pure functions.
// Contract (new in tools/art/scene-metrics.ts):
// - LoadSample gets an optional part ({ part, of }), read from data-part by partOf(head).
// - loadsOf joins the parts of one load; sceneStats and loadCounts work per part and per load.
// - loadCounted(window, cpu, limit) is the counting rule; times are page ms, busy is in percent.
// - inControlBand, nextThrottle and controlVerdict are the control run; exitCodeOf is the exit code.

const sample = (o: Partial<LoadSample> = {}): LoadSample => ({
  run: 1,
  build: "new",
  name: "wood_path",
  decode: 20,
  draw: 4,
  t0: 0,
  end: 20,
  task: null,
  ...o,
});
function need<T>(v: T | undefined): T {
  if (v === undefined) throw new Error("missing stat");
  return v;
}
const p1 = (o: Partial<LoadSample> = {}): LoadSample => sample({ part: { part: 1, of: 2 }, ...o });
const p2 = (o: Partial<LoadSample> = {}): LoadSample => sample({ part: { part: 2, of: 2 }, ...o });

describe("partOf reads the mark of the root tag (#93 AC 1)", () => {
  it("reads 1/2 and 2/2", () => {
    const head = (m: string): string =>
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" data-part="' + m + '">';
    expect(partOf(head("1/2"))).toEqual({ part: 1, of: 2 });
    expect(partOf(head("2/2"))).toEqual({ part: 2, of: 2 });
  });
  it("is null for a whole file, and for a mark that is not on the root tag", () => {
    expect(partOf('<svg viewBox="0 0 1 1"><g id="a">')).toBeNull();
    expect(partOf('<svg viewBox="0 0 1 1"><g data-part="1/2">')).toBeNull();
    expect(partOf("")).toBeNull();
  });
});

describe("loadsOf joins the parts of one load (#93 AC 1)", () => {
  it("two parts are one load; a second visit is another load", () => {
    const loads = loadsOf([p1(), p2(), p1({ t0: 900 }), p2({ t0: 950 })]);
    expect(loads).toHaveLength(2);
    for (const l of loads) {
      expect(l.name).toBe("wood_path");
      expect(l.parts.map((p) => p.part?.part)).toEqual([1, 2]);
      expect(l.complete).toBe(true);
    }
  });
  it("another picture between the parts does not break the load", () => {
    const loads = loadsOf([p1(), sample({ name: "cart_camp" }), p2()]);
    expect(loads.filter((l) => l.name === "wood_path")).toHaveLength(1);
    expect(loads.find((l) => l.name === "wood_path")?.complete).toBe(true);
    expect(loads.find((l) => l.name === "cart_camp")?.parts).toHaveLength(1);
  });
  it("a file without parts is a complete load of one part", () => {
    const [l] = loadsOf([sample({ name: "cart_camp" })]);
    expect(l?.parts).toHaveLength(1);
    expect(l?.complete).toBe(true);
  });
  it("part 1 alone is an incomplete load; the walks stay apart", () => {
    const loads = loadsOf([p1({ run: 1 }), p1({ run: 2 }), p2({ run: 2 })]);
    expect(loads.map((l) => [l.run, l.complete])).toEqual([
      [1, false],
      [2, true],
    ]);
  });
});

describe("sceneStats works per part (#93 AC 4, D36 per part)", () => {
  const samples = [
    p1({ run: 1, decode: 20, draw: 4 }),
    p2({ run: 1, decode: 25, draw: 5 }),
    p1({ run: 1, decode: 99, draw: 9 }), // a second visit in the same walk: not the first load
    p2({ run: 1, decode: 99, draw: 9 }),
    p1({ run: 2, decode: 30, draw: 3 }),
    p2({ run: 2, decode: 28, draw: 6 }),
  ];
  const stats = sceneStats(samples);
  const named = (n: string): SceneStats | undefined => stats.find((s) => s.name === n);

  it("has one row per part, named wood_path 1/2 and wood_path 2/2, first load of each walk", () => {
    expect(stats.map((s) => s.name).sort()).toEqual(["wood_path 1/2", "wood_path 2/2"]);
    expect(named("wood_path 1/2")?.runs).toBe(2);
    expect(named("wood_path 2/2")?.runs).toBe(2);
    expect(named("wood_path 1/2")?.decode).toMatchObject({ min: 20, max: 30 });
  });
  it("part 1 is its decode; part 2 is its decode plus both drawImage calls", () => {
    expect(named("wood_path 1/2")?.decodeDraw).toMatchObject({ min: 20, max: 30 });
    // run 1: 25 + 4 + 5; run 2: 28 + 3 + 6
    expect(named("wood_path 2/2")?.decodeDraw).toMatchObject({ min: 34, max: 37 });
  });
  it("part 2 is under 50 ms at 49.9 and over at 50, with both draws counted", () => {
    const at = (draw2: number): SceneStats =>
      need(
        sceneStats([p1({ decode: 20, draw: 10 }), p2({ decode: 25, draw: draw2 })]).find(
          (s) => s.name === "wood_path 2/2",
        ),
      );
    expect(meetsBudget(at(14.9)).decodeDraw).toBe(true);
    expect(meetsBudget(at(15)).decodeDraw).toBe(false);
  });
  it("a part's decode is over at a median of 40 or a single decode over 45", () => {
    const of = (d: number[]): SceneStats =>
      need(sceneStats(d.map((decode, i) => p1({ run: i + 1, decode, draw: 0 })))[0]);
    expect(meetsBudget(of([40, 40, 40])).decode).toBe(false);
    expect(meetsBudget(of([39.9, 39.9, 45])).decode).toBe(true);
    expect(meetsBudget(of([30, 30, 45.1])).decode).toBe(false);
  });
});

describe("loadCounts counts two parts as one load (#93)", () => {
  it("a walk with one load of wood_path in two parts is one decode of wood_path", () => {
    const [c] = loadCounts([p1({ run: 1 }), p2({ run: 1 }), p1({ run: 2 }), p2({ run: 2 })], {
      new: 2,
    });
    expect(c?.name).toBe("wood_path");
    expect(c?.perRun).toMatchObject({ min: 1, median: 1, max: 1 });
  });
  it("two loads in one walk count two", () => {
    const [c] = loadCounts([p1(), p2(), p1(), p2()], { new: 1 });
    expect(c?.perRun.max).toBe(2);
  });
});

// A load from t0 = 10000 to end = 10030. The windows are the second before and the second after.
const W = { t0: 10000, end: 10030 };
function run(from: number, to: number, busy: number, step = 150): CpuSample[] {
  const out: CpuSample[] = [];
  for (let t = from; t + step <= to; t += step) out.push({ from: t, to: t + step, busy });
  return out;
}
const flat = (busy: number): CpuSample[] => run(9000, 11100, busy);
const before = (list: CpuSample[]): CpuSample[] => list.filter((s) => s.to <= 10000);
const after = (list: CpuSample[]): CpuSample[] => list.filter((s) => s.from >= 10030);

describe("loadCounted: the CPU counting rule (#93, #90)", () => {
  it("a quiet machine counts, with no reason", () => {
    expect(loadCounted(W, flat(10))).toEqual({ counted: true, reasons: [] });
  });
  it("29.9 percent counts; 30 and 30.1 do not, before the load or after it", () => {
    const one = (at: number, busy: number): CpuSample[] =>
      flat(10).map((s) => (s.from === at ? { ...s, busy } : s));
    for (const at of [9300, 10350]) {
      expect(loadCounted(W, one(at, 29.9)).counted, "29.9 at " + at).toBe(true);
      const r30 = loadCounted(W, one(at, 30));
      expect(r30.counted, "30 at " + at).toBe(false);
      expect(r30.reasons.join(" ")).toMatch(/30/u);
      expect(loadCounted(W, one(at, 30.1)).counted, "30.1 at " + at).toBe(false);
    }
  });
  it("a sample that is not fully inside a window does not belong to it", () => {
    // 9900 to 10050 overlaps the load start, 10800 to 10950 is inside; 10950 to 11100 leaves.
    const list = flat(10).map((s) => (s.from === 9900 ? { ...s, busy: 95 } : s));
    expect(loadCounted(W, list).counted).toBe(true);
    const late = flat(10).map((s) => (s.from === 10950 ? { ...s, busy: 95 } : s));
    expect(loadCounted(W, late).counted).toBe(true);
  });
  it("the limit is an option: 20 percent is busy at a limit of 15, quiet at 30", () => {
    expect(loadCounted(W, flat(20), 15).counted).toBe(false);
    expect(loadCounted(W, flat(20), 30).counted).toBe(true);
  });
  it("needs 4 samples in each window: 3 do not count, 4 do", () => {
    const three = [...[9100, 9400, 9700].map((t) => ({ from: t, to: t + 150, busy: 10 }))];
    const four = [...three, { from: 9850, to: 9990, busy: 10 }];
    const tail = after(flat(10));
    const r = loadCounted(W, [...three, ...tail]);
    expect(r.counted).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/sample/iu);
    expect(loadCounted(W, [...four, ...tail]).counted).toBe(true);
    expect(loadCounted(W, [...before(flat(10)), ...tail.slice(0, 3)]).counted).toBe(false);
  });
  it("no samples at all do not count", () => {
    expect(loadCounted(W, []).counted).toBe(false);
  });
  it("a gap of 300 ms between samples is allowed, 301 ms is not", () => {
    const head: CpuSample[] = [
      { from: 9000, to: 9150, busy: 10 },
      { from: 9150, to: 9300, busy: 10 },
      { from: 9300, to: 9450, busy: 10 },
    ];
    const tail = after(flat(10));
    const ok = [...head, { from: 9750, to: 9900, busy: 10 }, ...tail];
    const bad = [...head, { from: 9751, to: 9900, busy: 10 }, ...tail];
    expect(loadCounted(W, ok).counted).toBe(true);
    const r = loadCounted(W, bad);
    expect(r.counted).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/gap/iu);
  });
  it("the samples of both windows are checked, not only the nearer one", () => {
    const list = [...before(flat(10)), ...after(flat(10)).slice(0, 2)];
    expect(loadCounted(W, list).counted).toBe(false);
  });
});

describe("the control run and the verdict (#93, #90)", () => {
  const nine = (v: number): number[] => Array.from({ length: 9 }, () => v);

  it("the band is 28 to 35 ms, both ends included", () => {
    expect(inControlBand(27.9)).toBe(false);
    expect(inControlBand(28)).toBe(true);
    expect(inControlBand(35)).toBe(true);
    expect(inControlBand(35.1)).toBe(false);
  });
  it("the next throttle goes 0.5 up when the control is too fast, 0.5 down when too slow", () => {
    expect(nextThrottle(6, 27.9)).toBe(6.5);
    expect(nextThrottle(6, 35.1)).toBe(5.5);
    expect(nextThrottle(6.5, 20)).toBe(7);
    expect(nextThrottle(6, 28)).toBeNull();
    expect(nextThrottle(6, 35)).toBeNull();
  });
  it("valid when both medians of 9 counted loads are in the band", () => {
    const v = controlVerdict({ before: nine(30), after: nine(34), throttle: 6 });
    expect(v).toEqual({
      valid: true,
      medians: { before: 30, after: 34 },
      reasons: [],
      next: null,
    });
    expect(controlVerdict({ before: nine(28), after: nine(35), throttle: 6 }).valid).toBe(true);
  });
  it("invalid when either median is out of the band, and names the next throttle", () => {
    const slow = controlVerdict({ before: nine(36), after: nine(37), throttle: 6 });
    expect([slow.valid, slow.next]).toEqual([false, 5.5]);
    const fast = controlVerdict({ before: nine(27), after: nine(27.5), throttle: 6 });
    expect([fast.valid, fast.next]).toEqual([false, 6.5]);
    const one = controlVerdict({ before: nine(30), after: nine(36), throttle: 6 });
    expect([one.valid, one.next]).toEqual([false, 5.5]);
    expect(one.reasons.length).toBeGreaterThan(0);
  });
  it("invalid with fewer than 9 counted control loads before or after, and no throttle advice", () => {
    const few = controlVerdict({ before: nine(30).slice(0, 8), after: nine(30), throttle: 6 });
    expect([few.valid, few.next]).toEqual([false, null]);
    expect(few.reasons.join(" ")).toMatch(/9/u);
    expect(controlVerdict({ before: nine(30), after: [], throttle: 6 }).valid).toBe(false);
  });
  it("the number of control loads is an option", () => {
    const v = controlVerdict({ before: [30, 30], after: [30, 30], throttle: 6, need: 2 });
    expect(v.valid).toBe(true);
  });
});

describe("the exit code (#93)", () => {
  it("0 passed, 1 a criterion failed, 3 an invalid set (which wins over a failure)", () => {
    expect(exitCodeOf({ invalid: false, failed: false })).toBe(0);
    expect(exitCodeOf({ invalid: false, failed: true })).toBe(1);
    expect(exitCodeOf({ invalid: true, failed: false })).toBe(3);
    expect(exitCodeOf({ invalid: true, failed: true })).toBe(3);
  });
});

describe("the options of the gate (#93)", () => {
  it("--gate, --control, --need, --control-loads and --count-limit are read", () => {
    const { opts } = parseCli([
      ...["--gate", "wood_path", "--control", "cart_camp", "--need", "18"],
      ...["--control-loads", "9", "--count-limit", "30", "--throttle", "6.5"],
    ]);
    expect(opts).toMatchObject({
      gate: "wood_path",
      control: "cart_camp",
      need: "18",
      "control-loads": "9",
      "count-limit": "30",
    });
  });
  it("the throttle takes half steps", () => {
    expect(numberOpt("6.5", 4, "throttle")).toBe(6.5);
    expect(numberOpt("0.5", 4, "throttle")).toBe(0.5);
  });
  it("the defaults: 18 counted loads, 9 control loads, a counting limit of 30, max-load 15", () => {
    expect(MEASURE_DEFAULTS).toMatchObject({
      need: 18,
      controlLoads: 9,
      countLimit: 30,
      maxLoad: 15,
    });
  });
});
