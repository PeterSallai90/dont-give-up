import { describe, expect, it, vi } from "vitest";
import { mod, type Beat } from "./helpers/intro-api";
import { deferred, flush, type Deferred } from "./helpers/story-view-rig";

// Issue #19 AC 8 and AC 12 (loader side): one load at a time, beat n + 1 ahead, release, late
// landing.
// ASSUMPTION (the plan lists only the members): new IntroStills<T>({ load(beat), release(art),
// onReady(beat), warn(beat, error) }).
interface StillsApi {
  enter(beat: Beat): void;
  leave(beat: Beat): void;
  get(beat: Beat): unknown;
  destroy(): void;
  /** Addendum 2: gives art or the running load of a beat away to a new owner. */
  take(beat: Beat): { art: unknown; load: Promise<unknown> | undefined };
}
async function make(): Promise<{
  s: StillsApi;
  calls: string[];
  loads: Map<number, Deferred<unknown>>;
  released: unknown[];
  ready: number[];
  warn: ReturnType<typeof vi.fn>;
  art: (b: number) => { beat: number };
}> {
  const { IntroStills } = await mod<{ IntroStills: new (deps: unknown) => StillsApi }>(
    "src/game/intro-stills.ts",
    ["IntroStills"],
  );
  const calls: string[] = [];
  const loads = new Map<number, Deferred<unknown>>();
  const released: unknown[] = [];
  const ready: number[] = [];
  const warn = vi.fn();
  const arts = new Map<number, { beat: number }>();
  const art = (b: number): { beat: number } => {
    if (!arts.has(b)) arts.set(b, { beat: b });
    return arts.get(b) as { beat: number };
  };
  const s = new IntroStills({
    load: (b: number) => {
      calls.push(`load${b}`);
      const d = deferred<unknown>();
      loads.set(b, d);
      return d.promise;
    },
    release: (a: unknown) => released.push(a),
    onReady: (b: number) => ready.push(b),
    warn,
  });
  return { s, calls, loads, released, ready, warn, art };
}
const land = async (m: Awaited<ReturnType<typeof make>>, b: number): Promise<void> => {
  m.loads.get(b)?.resolve(m.art(b));
  await flush();
};

describe("AC 12: n + 1 is loaded ahead, one load at a time, in order", () => {
  it("enter(1) loads still 1 first and still 2 only when 1 has landed", async () => {
    const m = await make();
    m.s.enter(1);
    await flush();
    expect(m.calls).toEqual(["load1"]);
    await land(m, 1);
    expect(m.ready).toEqual([1]);
    expect(m.s.get(1)).toBe(m.art(1));
    expect(m.calls).toEqual(["load1", "load2"]);
  });

  it("enter(2) requests 3 and does not load 2 again", async () => {
    const m = await make();
    m.s.enter(1);
    await land(m, 1);
    await land(m, 2);
    m.s.enter(2);
    await flush();
    expect(m.calls).toEqual(["load1", "load2", "load3"]);
  });

  it("when the current still is missing it loads first, then the next", async () => {
    const m = await make();
    m.s.enter(1);
    await flush();
    m.s.enter(2);
    await flush();
    expect(m.calls).toEqual(["load1"]);
    await land(m, 1);
    expect(m.calls.slice(1)).toEqual(["load2"]);
    await land(m, 2);
    expect(m.calls.slice(2)).toEqual(["load3"]);
  });

  it("entering the same beat twice never loads twice", async () => {
    const m = await make();
    m.s.enter(1);
    m.s.enter(1);
    await land(m, 1);
    await land(m, 2);
    expect(m.calls).toEqual(["load1", "load2"]);
  });
});

describe("AC 8: failed and late loads", () => {
  it("leave() while a still is loading frees the queue: a hanging load costs only its own picture", async () => {
    const m = await make();
    m.s.enter(1);
    await flush();
    expect(m.calls).toEqual(["load1"]);
    m.s.leave(1);
    m.s.enter(2);
    await flush();
    expect(m.calls).toContain("load2");
    await land(m, 2);
    expect(m.s.get(2)).toBe(m.art(2));
    expect(m.ready).toContain(2);
  });

  it("a failed load is logged, shows nothing, and does not stop the next one", async () => {
    const m = await make();
    m.s.enter(1);
    await flush();
    m.loads.get(1)?.reject(new Error("decode failed"));
    await flush();
    expect(m.warn).toHaveBeenCalled();
    expect(m.ready).toEqual([]);
    expect(m.s.get(1)).toBeUndefined();
    expect(m.calls).toEqual(["load1", "load2"]);
    await land(m, 2);
    expect(m.ready).toEqual([2]);
  });

  it("leave releases the still", async () => {
    const m = await make();
    m.s.enter(1);
    await land(m, 1);
    await land(m, 2);
    m.s.leave(1);
    expect(m.released).toEqual([m.art(1)]);
    expect(m.s.get(1)).toBeUndefined();
    expect(m.s.get(2)).toBe(m.art(2));
  });

  it("a load that lands after its beat is left is released unseen", async () => {
    const m = await make();
    m.s.enter(1);
    await flush();
    m.s.leave(1);
    await land(m, 1);
    expect(m.released).toContain(m.art(1));
    expect(m.ready).not.toContain(1);
    expect(m.s.get(1)).toBeUndefined();
  });

  it("destroy releases everything held and anything that lands later", async () => {
    const m = await make();
    m.s.enter(1);
    await land(m, 1);
    m.s.destroy();
    expect(m.released).toContain(m.art(1));
    await land(m, 2);
    expect(m.released).toContain(m.art(2));
    expect(m.ready).toEqual([1]);
    m.s.enter(3);
    await flush();
    expect(m.calls).not.toContain("load3");
  });
});

describe("addendum 2: take(5) gives picture 5 to a new owner, one owner and one load", () => {
  it("art that is ready: returned, and the queue never releases it (not on leave, not on destroy)", async () => {
    const m = await make();
    m.s.enter(4);
    await land(m, 4);
    await land(m, 5);
    const five = m.art(5);
    const got = m.s.take(5);
    expect(got.art).toBe(five);
    expect(got.load).toBeUndefined();
    expect(m.s.get(5)).toBeUndefined();
    m.s.leave(5);
    m.s.destroy();
    expect(m.released).not.toContain(five);
    expect(m.released).toContain(m.art(4));
  });

  it("a load that is running: the same promise is returned and the landing is not released", async () => {
    const m = await make();
    m.s.enter(4);
    await land(m, 4);
    expect(m.calls).toContain("load5");
    const got = m.s.take(5);
    expect(got.art).toBeUndefined();
    expect(got.load).toBeDefined();
    m.loads.get(5)?.resolve(m.art(5));
    expect(await got.load).toBe(m.art(5));
    await flush();
    m.s.destroy();
    expect(m.released).not.toContain(m.art(5));
    expect(m.calls.filter((c) => c === "load5")).toHaveLength(1);
  });

  it("never asked for: nothing to give, and the queue does not load it afterwards (one load)", async () => {
    const m = await make();
    const got = m.s.take(5);
    expect(got).toEqual({ art: undefined, load: undefined });
    m.s.enter(4);
    await land(m, 4);
    await flush();
    expect(m.calls).not.toContain("load5");
  });

  it("a load that failed: nothing to give, no second try", async () => {
    const m = await make();
    m.s.enter(4);
    await land(m, 4);
    m.loads.get(5)?.reject(new Error("decode"));
    await flush();
    expect(m.s.take(5)).toEqual({ art: undefined, load: undefined });
    expect(m.calls.filter((c) => c === "load5")).toHaveLength(1);
  });
});
