import { describe, expect, it } from "vitest";
import {
  canWalkGate,
  controlVerdict,
  loadsOf,
  makeSetMeta,
  poolSets,
  requestToDrawn,
  verdictOf,
  type LoadSample,
  type PoolLoad,
  type PoolSet,
  type SetMeta,
} from "../tools/art/scene-metrics";

// #93 review round 1, M1: pooling and the final verdict as pure functions. Contract (new in
// tools/art/scene-metrics.ts):
// - PoolLoad = { build, role, run, counted, samples }: one load of a walk, as the tool stores it.
// - SetMeta = makeSetMeta({ target, view (tag), lang, throttle, reference, limit, builds,
//   control })
//   where builds = { base, new } are build identities and control is the ControlVerdict or null
//   (a --reference set has no control). The JSON of a set is { meta, loads }.
// - poolSets(current, sets: { id, meta, loads }[]) = { loads, refused: { id, reason }[] }: the
//   counted gate loads of the sets that fit, runs made unique; a set that does not fit is refused.
// - verdictOf({ target, need, reference, control, loads, walks, maxWalks }) = { passed, invalid,
//   failed, code, newCount, reasons }: loads are all counted gate loads (new, base, pooled).
// - canWalkGate({ walks, maxWalks, controlLoads, reference }): may another gate walk start while
//   the walks of the closing control stay reserved.
// - requestToDrawn(load) = end of the last part minus the request (sample.request), else minus t0.

const nine = (v: number): number[] => Array.from({ length: 9 }, () => v);
const GOOD = controlVerdict({ before: nine(30), after: nine(31), throttle: 6 });
const BAD = controlVerdict({ before: nine(40), after: nine(41), throttle: 6 });
const BUILDS = { base: "base-1", new: "new-1" };

const meta = (o: Partial<Parameters<typeof makeSetMeta>[0]> = {}): SetMeta =>
  makeSetMeta({
    target: "wood_path",
    view: "360x640@2",
    lang: "hu",
    throttle: 6,
    reference: false,
    limit: 30,
    builds: BUILDS,
    control: GOOD,
    ...o,
  });

const sample = (build: string, run: number, o: Partial<LoadSample> = {}): LoadSample => ({
  run,
  build,
  name: "wood_path",
  decode: 20,
  draw: 4,
  t0: 0,
  end: 20,
  task: null,
  ...o,
});
/** A load in two parts; part 2 holds its decode plus both draws (the tool adds part 1's draw). */
function twoParts(build: string, run: number, p2Decode = 25, p2Draw = 5): PoolLoad {
  return {
    build,
    role: "gate",
    run,
    counted: true,
    samples: [
      sample(build, run, { part: { part: 1, of: 2 } }),
      sample(build, run, { part: { part: 2, of: 2 }, decode: p2Decode, draw: p2Draw }),
    ],
  };
}
const inOnePiece = (build: string, run: number): PoolLoad => ({
  build,
  role: "gate",
  run,
  counted: true,
  samples: [sample(build, run)],
});
const many = (n: number, build: string, from = 1, make = twoParts): PoolLoad[] =>
  Array.from({ length: n }, (_, i) => make(build, from + i));

const verdict = (
  loads: PoolLoad[],
  o: Record<string, unknown> = {},
): ReturnType<typeof verdictOf> =>
  verdictOf({
    target: "wood_path",
    need: 18,
    reference: false,
    control: GOOD,
    loads,
    walks: 40,
    maxWalks: 80,
    ...o,
  } as Parameters<typeof verdictOf>[0]);

describe("the JSON of a set (#93 M1)", () => {
  it("stores the control verdict, build identity, reference flag and count limit", () => {
    const m = JSON.parse(JSON.stringify(meta({ limit: 25, reference: true, control: null })));
    expect(m).toMatchObject({
      target: "wood_path",
      throttle: 6,
      limit: 25,
      reference: true,
      builds: BUILDS,
      control: null,
    });
    const kept = JSON.parse(JSON.stringify(meta({ control: BAD })));
    expect(kept.control).toMatchObject({ valid: false });
    expect(kept.control.reasons.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(meta())).control.valid).toBe(true);
  });
});

describe("poolSets: which earlier sets may be added (#93 M1)", () => {
  const set = (id: string, m: SetMeta, loads: PoolLoad[]): PoolSet => ({ id, meta: m, loads });
  const fits = (m: SetMeta, current = meta()): ReturnType<typeof poolSets> =>
    poolSets(current, [set("a.json", m, many(3, "new"))]);

  it("takes the counted gate loads of a set that fits, and no control or uncounted loads", () => {
    const loads: PoolLoad[] = [
      ...many(3, "new"),
      { ...twoParts("new", 9), counted: false },
      { ...twoParts("base", 10), role: "control" },
    ];
    const r = poolSets(meta(), [set("a.json", meta(), loads)]);
    expect(r.refused).toEqual([]);
    expect(r.loads).toHaveLength(3);
    expect(r.loads.every((l) => l.role === "gate" && l.counted)).toBe(true);
  });
  it("refuses a set whose control was not valid, with the reason", () => {
    const r = fits(meta({ control: BAD }));
    expect(r.loads).toEqual([]);
    expect(r.refused).toHaveLength(1);
    expect(r.refused[0]?.id).toBe("a.json");
    expect(r.refused[0]?.reason).toMatch(/control/iu);
  });
  it("refuses another new build and another base build", () => {
    for (const builds of [
      { ...BUILDS, new: "new-2" },
      { ...BUILDS, base: "base-2" },
    ]) {
      const r = fits(meta({ builds }));
      expect(r.loads).toEqual([]);
      expect(r.refused[0]?.reason).toMatch(/build/iu);
    }
  });
  it("refuses a set of another reference setting, both ways", () => {
    const ref = meta({ reference: true, control: null });
    expect(fits(ref).refused[0]?.reason).toMatch(/reference/iu);
    expect(fits(meta(), ref).refused[0]?.reason).toMatch(/reference/iu);
  });
  it("refuses a set with another count limit", () => {
    const r = fits(meta({ limit: 40 }));
    expect(r.loads).toEqual([]);
    expect(r.refused[0]?.reason).toMatch(/limit/iu);
  });
  it("refuses another view, throttle or picture", () => {
    expect(fits(meta({ view: "1280x720@1" })).refused[0]?.reason).toMatch(/view/iu);
    expect(fits(meta({ throttle: 6.5 })).refused[0]?.reason).toMatch(/throttle/iu);
    expect(fits(meta({ target: "wood_road" })).refused[0]?.reason).toMatch(/picture|target/iu);
  });
  it("a set that was only short of loads stays poolable", () => {
    const r = poolSets(meta(), [set("short.json", meta(), many(5, "new"))]);
    expect(r.refused).toEqual([]);
    expect(r.loads).toHaveLength(5);
  });
  it("a reference set pools with a reference run; a normal run needs a control verdict", () => {
    const ref = meta({ reference: true, control: null });
    expect(poolSets(ref, [set("r.json", ref, many(2, "new"))]).loads).toHaveLength(2);
    const noControl = meta({ control: null });
    const r = poolSets(meta(), [set("n.json", noControl, many(2, "new"))]);
    expect(r.loads).toEqual([]);
    expect(r.refused[0]?.reason).toMatch(/control/iu);
  });
  it("the same file given twice counts once", () => {
    const s = set("a.json", meta(), many(4, "new"));
    expect(poolSets(meta(), [s, s]).loads).toHaveLength(4);
    expect(poolSets(meta(), [s, { ...s }]).loads).toHaveLength(4);
  });
  it("runs stay unique across sets", () => {
    const r = poolSets(meta(), [
      set("a.json", meta(), many(3, "new")),
      set("b.json", meta(), many(3, "new")),
    ]);
    expect(r.loads).toHaveLength(6);
    expect(new Set(r.loads.map((l) => l.run)).size).toBe(6);
    for (const l of r.loads) for (const s of l.samples) expect(s.run).toBe(l.run);
  });
});

describe("verdictOf: when the set passes (#93 M1)", () => {
  it("18 counted new loads in two parts and a valid control pass", () => {
    const v = verdict(many(18, "new"));
    expect(v).toMatchObject({ passed: true, invalid: false, failed: false, code: 0, newCount: 18 });
    expect(v.reasons).toEqual([]);
  });
  it("only loads of the new build count toward the need", () => {
    const v = verdict([...many(9, "new"), ...many(18, "base", 100)]);
    expect(v.newCount).toBe(9);
    expect(v.passed).toBe(false);
    expect(v.code).toBe(3);
    expect(v.reasons.join(" ")).toMatch(/18/u);
  });
  it("base loads only is never a pass", () => {
    const v = verdict(many(18, "base"));
    expect([v.passed, v.newCount, v.code]).toEqual([false, 0, 3]);
    expect(verdict([]).passed).toBe(false);
  });
  it("loads that are not counted do not count", () => {
    const loads = many(18, "new").map((l, i) => (i < 3 ? { ...l, counted: false } : l));
    const v = verdict(loads);
    expect([v.newCount, v.passed, v.code]).toEqual([15, false, 3]);
  });
  it("never passes without both new part rows (1/2 and 2/2)", () => {
    const onlyOne = many(18, "new").map((l) => ({ ...l, samples: l.samples.slice(0, 1) }));
    expect(verdict(onlyOne).passed).toBe(false);
    expect(verdict(onlyOne).code).not.toBe(0);
    const onlyTwo = many(18, "new").map((l) => ({ ...l, samples: l.samples.slice(1) }));
    expect(verdict(onlyTwo).passed).toBe(false);
  });
  it("never passes when the new build loaded the picture in one piece", () => {
    const v = verdict(many(18, "new", 1, inOnePiece));
    expect(v.passed).toBe(false);
    expect(v.code).not.toBe(0);
    expect(v.reasons.join(" ")).toMatch(/part/iu);
    // The base loaded in two parts does not stand in for the new build.
    const mixed = verdict([...many(18, "new", 1, inOnePiece), ...many(18, "base", 100)]);
    expect(mixed.passed).toBe(false);
  });
  it("an invalid control, or none outside a reference run, is an invalid set (3)", () => {
    expect(verdict(many(18, "new"), { control: BAD })).toMatchObject({ passed: false, code: 3 });
    expect(verdict(many(18, "new"), { control: null })).toMatchObject({ passed: false, code: 3 });
  });
  it("a reference run has no control and can pass", () => {
    const v = verdict(many(18, "new"), { control: null, reference: true });
    expect([v.passed, v.code]).toEqual([true, 0]);
  });
  it("a part of the new build at 50 ms fails (1); 49.9 passes; the base is not judged", () => {
    // part 2 is 20 + 4 (decode and part 1 draw) ... the sample holds its own draw: 25 + 24.9
    expect(verdict(many(18, "new", 1, (b, r) => twoParts(b, r, 25, 20.9))).passed).toBe(true);
    const slow = verdict(many(18, "new", 1, (b, r) => twoParts(b, r, 25, 21)));
    expect([slow.passed, slow.failed, slow.invalid, slow.code]).toEqual([false, true, false, 1]);
    const slowBase = [
      ...many(18, "new"),
      ...many(5, "base", 100, (b, r) => twoParts(b, r, 60, 40)),
    ];
    expect(verdict(slowBase).passed).toBe(true);
  });
  it("an invalid set wins over a failed criterion", () => {
    const slow = many(10, "new", 1, (b, r) => twoParts(b, r, 25, 40));
    expect(verdict(slow).code).toBe(3);
  });
});

describe("verdictOf and the last allowed walk (#93 M1)", () => {
  it("a set that finishes exactly on the last allowed walk is valid", () => {
    const v = verdict(many(18, "new"), { walks: 80, maxWalks: 80 });
    expect([v.passed, v.invalid, v.code]).toEqual([true, false, 0]);
  });
  it("a set that ran out of walks without enough loads is invalid and says why", () => {
    const v = verdict(many(10, "new"), { walks: 80, maxWalks: 80 });
    expect([v.passed, v.code]).toEqual([false, 3]);
    expect(v.reasons.join(" ")).toMatch(/max-walks|walks/iu);
  });
});

describe("canWalkGate: walks for the closing control are reserved (#93 M1)", () => {
  const at = (walks: number, extra: object = {}): boolean =>
    canWalkGate({ walks, maxWalks: 30, controlLoads: 9, reference: false, ...extra });
  it("a gate walk may start while the closing control still fits in the max-walks", () => {
    expect(at(20)).toBe(true); // 21 + 9 = 30
    expect(at(21)).toBe(false);
    expect(at(0)).toBe(true);
  });
  it("a reference run has no closing control and may use every walk", () => {
    expect(at(29, { reference: true })).toBe(true);
    expect(at(30, { reference: true })).toBe(false);
  });
});

describe("requestToDrawn starts at the request (#93 M1)", () => {
  const parts = (withRequest: boolean): LoadSample[] => [
    sample("new", 1, {
      part: { part: 1, of: 2 },
      t0: 130,
      end: 150,
      ...(withRequest ? { request: 100 } : {}),
    }),
    sample("new", 1, { part: { part: 2, of: 2 }, t0: 155, end: 190 }),
  ];
  const first = (s: LoadSample[]): Parameters<typeof requestToDrawn>[0] => {
    const l = loadsOf(s)[0];
    if (!l) throw new Error("no load");
    return l;
  };
  it("counts from the request to the end of the last part, not from the decode of part 1", () => {
    expect(requestToDrawn(first(parts(true)))).toBe(90);
  });
  it("falls back to the start of part 1 when no request was seen", () => {
    expect(requestToDrawn(first(parts(false)))).toBe(60);
  });
});
