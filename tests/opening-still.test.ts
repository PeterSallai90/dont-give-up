/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mod } from "./helpers/intro-api";
import { deferred, flush, type Deferred } from "./helpers/story-view-rig";

// Issue #19, owner decision of 2026-12-11 (addendum 2, section 3): OpeningStill owns picture 5
// from the hand-over of the intro until P0-1 is answered. No Pixi, no DOM: fake pictures, a fake
// frame clock. ASSUMPTION: the interfaces of addendum 2 section 4. Fades: 0.3 s in, 0.5 s out;
// the tests tick generously (the first tick of a fade may be dropped) and never pin a frame.

interface Art {
  id: number;
}
interface Handover {
  pictures: Promise<any>;
  art: Art | undefined;
  load: Promise<Art> | undefined;
  alpha: number;
}
interface Still {
  take(h: Handover): void;
  restore(): void;
  leave(): void;
  destroy(): void;
}
type Method = "backdrop" | "loadStill" | "releaseStill" | "draw" | "end";

function make(
  o: {
    motion?: boolean;
    backdrop?: () => Promise<void>;
    loadStill?: () => Promise<Art>;
    breakAt?: { method: Method; mode: "throw" | "reject" };
    picturesPromise?: Promise<any>;
  } = {},
) {
  const calls: string[] = [];
  const draws: { alpha: number | undefined; white: number; beat: number; art: Art | undefined }[] =
    [];
  const released: Art[] = [];
  const motion = { on: o.motion ?? true };
  let tick: ((dt: number) => void) | undefined;
  let starts = 0;
  const states: string[] = [];
  let artSeq = 0;
  const brk = (m: Method): Promise<never> | undefined => {
    if (o.breakAt?.method !== m) return;
    if (o.breakAt.mode === "throw") throw new Error(m + " failed");
    return Promise.reject(new Error(m + " failed"));
  };
  const pictures = {
    backdrop: (id: string) => {
      calls.push("backdrop:" + id);
      const b = brk("backdrop");
      if (b) return b;
      return o.backdrop ? o.backdrop() : Promise.resolve();
    },
    preload: () => Promise.resolve(),
    loadStill: (beat: number) => {
      calls.push("loadStill:" + String(beat));
      const b = brk("loadStill");
      if (b) return b;
      return o.loadStill ? o.loadStill() : Promise.resolve({ id: ++artSeq });
    },
    releaseStill: (a: Art) => {
      calls.push("release");
      released.push(a);
      return brk("releaseStill");
    },
    draw: (frame: any, still: (b: number) => Art | undefined) => {
      calls.push("draw");
      const s = frame.stills.find((x: any) => x.beat === 5);
      draws.push({
        alpha: s?.alpha,
        white: frame.white,
        beat: frame.beat,
        art: s ? still(5) : undefined,
      });
      return brk("draw");
    },
    settle: () => undefined,
    end: () => {
      calls.push("end");
      return brk("end");
    },
  };
  const pics = o.picturesPromise ?? Promise.resolve(pictures);
  return {
    calls,
    draws,
    released,
    motion,
    states,
    pictures,
    pics,
    ticks: () => tick,
    starts: () => starts,
    running: () => tick !== undefined,
    deps: {
      pictures: () => pics,
      clock: {
        start: (f: (dt: number) => void) => {
          starts++;
          tick = f;
        },
        stop: () => {
          calls.push("clock:stop");
          tick = undefined;
        },
      },
      motion: () => motion.on,
      onChange: (s: string) => states.push(s),
    },
    /** Ticks the fade clock for ms in 50 ms steps. */
    async fade(ms: number) {
      for (let left = ms; left > 0; left -= 50) {
        tick?.(50);
        await flush();
      }
    },
    handover(over: Partial<Handover> = {}): Handover {
      return { pictures: pics, art: undefined, load: undefined, alpha: 1, ...over };
    },
  };
}
type Rig = ReturnType<typeof make>;

async function create(r: Rig): Promise<Still> {
  const { OpeningStill } = await mod<{ OpeningStill: new (deps: unknown) => Still }>(
    "src/game/opening-still.ts",
    ["OpeningStill"],
  );
  return new OpeningStill(r.deps);
}
const art = (id: number): Art => ({ id });
const stillAlphas = (r: Rig): number[] =>
  r.draws.filter((d) => d.alpha !== undefined).map((d) => d.alpha as number);
const count = (r: Rig, c: string): number => r.calls.filter((x) => x === c).length;
const noConsecutiveDuplicates = (a: string[]): boolean => a.every((s, i) => s !== a[i - 1]);

afterEach(() => vi.restoreAllMocks());

describe("take: the art is ready", () => {
  it("after a skip (alpha 1) the picture is drawn at once as a cut: no fade, no clock", async () => {
    const r = make();
    const s = await create(r);
    const a = art(1);
    s.take(r.handover({ art: a, alpha: 1 }));
    await flush();
    const drawn = r.draws.filter((d) => d.alpha !== undefined);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.every((d) => d.alpha === 1 && d.beat === 5 && d.white === 0)).toBe(true);
    expect(drawn.every((d) => d.art === a)).toBe(true);
    expect(r.starts()).toBe(0);
    expect(r.states.at(-1)).toBe("shown");
    expect(r.released).toEqual([]);
    expect(count(r, "end")).toBe(0);
  });

  it("a rest frame without a still clears the white of a skip (drawn once, white 0)", async () => {
    const r = make();
    const s = await create(r);
    s.take(r.handover({ art: art(1), alpha: 1 }));
    await flush();
    expect(r.draws.length).toBeGreaterThan(0);
    expect(r.draws.every((d) => d.white === 0)).toBe(true);
  });

  it("after a full play a running late fade goes on from the alpha last drawn, no jump", async () => {
    const r = make();
    const s = await create(r);
    s.take(r.handover({ art: art(1), alpha: 0.4 }));
    await flush();
    expect(stillAlphas(r)[0]).toBeCloseTo(0.4, 1);
    await r.fade(700);
    const a = stillAlphas(r);
    expect(a.at(-1)).toBe(1);
    for (let i = 1; i < a.length; i++)
      expect(a[i] as number).toBeGreaterThanOrEqual(a[i - 1] as number);
    expect(r.running()).toBe(false);
  });

  it("at rest the clock does not run (no frames for a resting picture)", async () => {
    const r = make();
    const s = await create(r);
    s.take(r.handover({ art: art(1), alpha: 1 }));
    await flush();
    await r.fade(1000);
    expect(r.running()).toBe(false);
    expect(r.states.at(-1)).toBe("shown");
  });
});

describe("take: the load of picture 5 is still running", () => {
  it("awaits that same load (no second loadStill), then fades in over about 0.3 s", async () => {
    const r = make();
    const s = await create(r);
    const d: Deferred<Art> = deferred();
    s.take(r.handover({ load: d.promise }));
    await flush();
    expect(count(r, "loadStill:5")).toBe(0);
    expect(stillAlphas(r)).toEqual([]);
    expect(r.states.at(-1)).toBe("open");
    d.resolve(art(1));
    await flush();
    await r.fade(100);
    const mid = stillAlphas(r).filter((x) => x > 0 && x < 1);
    expect(mid.length).toBeGreaterThan(0);
    expect(count(r, "release")).toBe(0);
    await r.fade(600);
    expect(stillAlphas(r).at(-1)).toBe(1);
    expect(r.running()).toBe(false);
    expect(r.states.at(-1)).toBe("shown");
    expect(count(r, "loadStill:5")).toBe(0);
  });

  it("reduced motion: the picture joins as a cut and the clock never starts", async () => {
    const r = make({ motion: false });
    const s = await create(r);
    const d: Deferred<Art> = deferred();
    s.take(r.handover({ load: d.promise }));
    d.resolve(art(1));
    await flush();
    expect(stillAlphas(r).length).toBeGreaterThan(0);
    expect(stillAlphas(r).every((x) => x === 1)).toBe(true);
    expect(r.starts()).toBe(0);
    expect(r.states.at(-1)).toBe("shown");
  });

  it("a load that fails: a console warning, the backdrop stays alone, nothing is released", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = make();
    const s = await create(r);
    const d: Deferred<Art> = deferred();
    s.take(r.handover({ load: d.promise }));
    d.reject(new Error("decode"));
    await flush();
    expect(warn).toHaveBeenCalled();
    expect(stillAlphas(r)).toEqual([]);
    expect(r.released).toEqual([]);
    expect(r.states).not.toContain("shown");
    expect(r.starts()).toBe(0);
    s.leave();
    await flush();
    expect(count(r, "end")).toBe(1);
  });

  it("a load that never lands costs only the picture", async () => {
    const r = make();
    const s = await create(r);
    s.take(r.handover({ load: new Promise(() => undefined) }));
    await r.fade(1000);
    expect(stillAlphas(r)).toEqual([]);
    expect(() => s.leave()).not.toThrow();
    await flush();
    expect(r.states.at(-1)).toBe("off");
  });
});

describe("take and restore: the picture was never asked for", () => {
  for (const how of ["early skip", "restore"] as const) {
    it(`${how}: cart_camp, then one load of still 5 when the backdrop has settled`, async () => {
      const gate: Deferred<void> = deferred();
      const r = make({ backdrop: () => gate.promise });
      const s = await create(r);
      if (how === "restore") s.restore();
      else s.take(r.handover());
      await flush();
      expect(r.calls.filter((c) => c !== "draw")[0]).toBe("backdrop:cart_camp");
      expect(count(r, "loadStill:5")).toBe(0);
      expect(r.states.at(-1)).toBe("open");
      gate.resolve();
      await flush();
      expect(count(r, "loadStill:5")).toBe(1);
      await r.fade(700);
      expect(stillAlphas(r).at(-1)).toBe(1);
      expect(r.states.at(-1)).toBe("shown");
      expect(count(r, "loadStill:5")).toBe(1);
    });
  }

  it("a backdrop that never settles also costs the picture (as for still 1)", async () => {
    const r = make({ backdrop: () => new Promise(() => undefined) });
    const s = await create(r);
    s.restore();
    await r.fade(1000);
    expect(count(r, "loadStill:5")).toBe(0);
    expect(() => s.destroy()).not.toThrow();
  });

  it("a backdrop that fails does not: the still is loaded anyway", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = make({ breakAt: { method: "backdrop", mode: "reject" } });
    const s = await create(r);
    s.restore();
    await flush();
    expect(count(r, "loadStill:5")).toBe(1);
  });

  it("restore asks Pixi once; a Pixi that never comes is harmless", async () => {
    const r = make({ picturesPromise: new Promise(() => undefined) });
    const s = await create(r);
    s.restore();
    await flush();
    expect(r.calls).toEqual([]);
    expect(() => s.destroy()).not.toThrow();
  });

  it("the load that fails: a warning, no picture, leave ends the pictures once", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = make({ loadStill: () => Promise.reject(new Error("404")) });
    const s = await create(r);
    s.restore();
    await flush();
    expect(warn).toHaveBeenCalled();
    expect(r.states).not.toContain("shown");
    s.leave();
    await flush();
    expect(count(r, "end")).toBe(1);
    expect(r.released).toEqual([]);
  });
});

describe("leave", () => {
  it("fades out over about 0.5 s from the current alpha, then stops the clock, releases, ends", async () => {
    const r = make();
    const s = await create(r);
    const a = art(1);
    s.take(r.handover({ art: a }));
    await flush();
    s.leave();
    expect(r.states.at(-1)).toBe("off");
    const before = r.draws.length;
    await r.fade(100);
    const falling = r.draws.slice(before).map((d) => d.alpha ?? 0);
    expect(falling.some((x) => x > 0 && x < 1)).toBe(true);
    expect(r.released).toEqual([]);
    expect(r.running()).toBe(true);
    await r.fade(700);
    expect(r.released).toEqual([a]);
    expect(count(r, "end")).toBe(1);
    expect(r.running()).toBe(false);
    const stop = r.calls.lastIndexOf("clock:stop");
    expect(stop).toBeGreaterThan(-1);
    expect(stop).toBeLessThan(r.calls.indexOf("release"));
    expect(r.calls.indexOf("release")).toBeLessThan(r.calls.indexOf("end"));
    for (let i = 1; i < falling.length; i++)
      expect(falling[i] as number).toBeLessThanOrEqual(falling[i - 1] as number);
    expect(noConsecutiveDuplicates(r.states)).toBe(true);
    expect(r.states.filter((x) => x === "off")).toHaveLength(1);
  });

  it("from the middle of the fade in: no jump up, it continues from the alpha it had", async () => {
    const r = make();
    const s = await create(r);
    const d: Deferred<Art> = deferred();
    s.take(r.handover({ load: d.promise }));
    d.resolve(art(1));
    await flush();
    await r.fade(100);
    const now = stillAlphas(r).at(-1) as number;
    expect(now).toBeLessThan(1);
    const n = r.draws.length;
    s.leave();
    await r.fade(800);
    for (const x of r.draws.slice(n).map((d2) => d2.alpha ?? 0))
      expect(x).toBeLessThanOrEqual(now + 1e-9);
    expect(count(r, "release")).toBe(1);
  });

  it("reduced motion (read when it leaves): a cut, no clock", async () => {
    const r = make();
    const s = await create(r);
    s.take(r.handover({ art: art(1) }));
    await flush();
    r.motion.on = false;
    s.leave();
    await flush();
    expect(r.starts()).toBe(0);
    expect(count(r, "release")).toBe(1);
    expect(count(r, "end")).toBe(1);
    expect(r.states.at(-1)).toBe("off");
  });

  it("while the picture is still waiting: gone at once; a late load is released unseen", async () => {
    const r = make();
    const s = await create(r);
    const d: Deferred<Art> = deferred();
    s.take(r.handover({ load: d.promise }));
    await flush();
    s.leave();
    await flush();
    expect(r.states.at(-1)).toBe("off");
    expect(count(r, "end")).toBe(1);
    const a = art(7);
    d.resolve(a);
    await flush();
    await r.fade(1000);
    expect(r.released).toEqual([a]);
    expect(stillAlphas(r)).toEqual([]);
    expect(r.starts()).toBe(0);
    expect(count(r, "end")).toBe(1);
  });

  it("before anything was taken, and twice: no throw, nothing happens twice", async () => {
    const r = make();
    const s = await create(r);
    expect(() => s.leave()).not.toThrow();
    s.take(r.handover({ art: art(1) }));
    await flush();
    s.leave();
    s.leave();
    await r.fade(1000);
    expect(count(r, "release")).toBe(1);
    expect(count(r, "end")).toBe(1);
  });
});

describe("take when not idle: the extra hand-over is released", () => {
  for (const how of ["restore", "second take"] as const) {
    it(`take after ${how} releases and ends the extra hand-over once, current picture untouched`, async () => {
      const r = make();
      const extra = make();
      const s = await create(r);
      if (how === "restore") s.restore();
      else s.take(r.handover({ art: art(1) }));
      await flush();
      const drawsBefore = r.draws.length;
      const releasedBefore = r.released.length;
      const endsBefore = r.calls.filter((c) => c === "end").length;
      const statesBefore = [...r.states];
      const a = art(9);
      s.take(extra.handover({ art: a }));
      await flush();
      expect(extra.released).toEqual([a]);
      expect(extra.calls.filter((c) => c === "end")).toHaveLength(1);
      expect(r.draws).toHaveLength(drawsBefore);
      expect(r.released).toHaveLength(releasedBefore);
      expect(r.calls.filter((c) => c === "end")).toHaveLength(endsBefore);
      expect(r.states).toEqual(statesBefore);
    });
  }
});

describe("take with the same pictures or after destroy (#19 review)", () => {
  it("a second take with the same pictures promise ends nothing; leave ends once", async () => {
    const r = make({ motion: false });
    const s = await create(r);
    const a = art(1);
    s.take(r.handover({ art: a }));
    await flush();
    s.take(r.handover({ art: art(2) }));
    await flush();
    expect(r.calls.filter((c) => c === "end")).toHaveLength(0);
    expect(r.released).not.toContain(a);
    s.leave();
    await flush();
    expect(r.calls.filter((c) => c === "end")).toHaveLength(1);
    expect(r.released.filter((x) => x === a)).toHaveLength(1);
  });

  it("the same art handed over twice is not released twice", async () => {
    const r = make({ motion: false });
    const s = await create(r);
    const a = art(1);
    s.take(r.handover({ art: a }));
    await flush();
    s.take(r.handover({ art: a }));
    await flush();
    expect(r.released).toHaveLength(0);
    s.leave();
    await flush();
    expect(r.released.filter((x) => x === a)).toHaveLength(1);
  });

  for (const from of ["waiting", "on", "restored"] as const) {
    for (const early of [false, true]) {
      it(`late hand-over after destroy from ${from}${early ? ", before the pictures resolve" : ""} ends it once and the own pictures once`, async () => {
        const d = deferred<any>();
        const r = make(early ? { picturesPromise: d.promise } : {});
        const b = make();
        const s = await create(r);
        if (from === "restored") s.restore();
        else
          s.take(
            r.handover({
              art: from === "on" ? art(1) : undefined,
              load: from === "waiting" ? new Promise<Art>(() => undefined) : undefined,
            }),
          );
        if (!early) await flush();
        s.destroy();
        const x = art(9);
        s.take(b.handover({ art: x }));
        if (early) d.resolve(r.pictures);
        await flush();
        await flush();
        expect(b.calls.filter((c) => c === "end")).toHaveLength(1);
        expect(b.released).toEqual([x]);
        expect(r.calls.filter((c) => c === "end")).toHaveLength(1);
      });
    }
  }
});

describe("destroy (Start a new game, the game is dropped)", () => {
  const states: [string, (r: Rig, s: Still) => Promise<void>][] = [
    [
      "waiting",
      async (r, s) => {
        s.take(r.handover({ load: new Promise(() => undefined) }));
        await flush();
      },
    ],
    [
      "fading in",
      async (r, s) => {
        const d: Deferred<Art> = deferred();
        s.take(r.handover({ load: d.promise }));
        d.resolve(art(1));
        await flush();
        await r.fade(100);
      },
    ],
    [
      "resting",
      async (r, s) => {
        s.take(r.handover({ art: art(1) }));
        await flush();
      },
    ],
    [
      "fading out",
      async (r, s) => {
        s.take(r.handover({ art: art(1) }));
        await flush();
        s.leave();
        await r.fade(100);
      },
    ],
  ];
  for (const [name, setup] of states) {
    it(`while ${name}: gone at once, clock stopped, art released once, ended once, no onChange`, async () => {
      const r = make();
      const s = await create(r);
      await setup(r, s);
      const changes = r.states.length;
      const drawn = r.draws.length;
      s.destroy();
      await flush();
      expect(r.running()).toBe(false);
      expect(r.states.length).toBe(changes);
      expect(count(r, "end")).toBe(1);
      const hadArt = name !== "waiting";
      expect(count(r, "release")).toBe(hadArt ? 1 : 0);
      await r.fade(1000);
      expect(r.draws.length).toBe(drawn);
      s.destroy();
      s.leave();
      await flush();
      expect(count(r, "end")).toBe(1);
      expect(count(r, "release")).toBe(hadArt ? 1 : 0);
    });
  }

  it("a load that lands after destroy is released and never drawn", async () => {
    const r = make();
    const s = await create(r);
    const d: Deferred<Art> = deferred();
    s.take(r.handover({ load: d.promise }));
    await flush();
    s.destroy();
    const a = art(3);
    d.resolve(a);
    await flush();
    expect(r.released).toEqual([a]);
    expect(stillAlphas(r)).toEqual([]);
  });

  it("a hand-over that arrives after destroy: the art is released, the pictures end, nothing is drawn", async () => {
    const r = make();
    const s = await create(r);
    s.destroy();
    const a = art(4);
    s.take(r.handover({ art: a }));
    await flush();
    expect(r.released).toEqual([a]);
    expect(count(r, "end")).toBe(1);
    expect(stillAlphas(r)).toEqual([]);
  });
});

describe("late Pixi", () => {
  it("the picture waits for the pictures and is drawn when they come", async () => {
    const late: Deferred<any> = deferred();
    const r = make({ picturesPromise: late.promise });
    const s = await create(r);
    s.take(r.handover({ art: art(1) }));
    await flush();
    expect(r.draws).toEqual([]);
    late.resolve(r.pictures);
    await flush();
    expect(stillAlphas(r).length).toBeGreaterThan(0);
  });

  it("destroyed before they come: when they come the art is released once and they end once", async () => {
    const late: Deferred<any> = deferred();
    const r = make({ picturesPromise: late.promise });
    const s = await create(r);
    const a = art(1);
    s.take({ ...r.handover({ art: a }), pictures: late.promise });
    await flush();
    s.destroy();
    late.resolve(r.pictures);
    await flush();
    expect(r.released).toEqual([a]);
    expect(count(r, "end")).toBe(1);
    expect(stillAlphas(r)).toEqual([]);
  });
});

describe("every picture call may throw or reject: the story never feels it", () => {
  const methods: Method[] = ["backdrop", "loadStill", "releaseStill", "draw", "end"];
  for (const method of methods) {
    for (const mode of ["throw", "reject"] as const) {
      it(`${method} ${mode}s: take, restore, leave and destroy do not throw; the rest still happens`, async () => {
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const r = make({ breakAt: { method, mode } });
        const s = await create(r);
        expect(() => s.restore()).not.toThrow();
        await flush();
        await r.fade(400);
        expect(() => s.leave()).not.toThrow();
        await r.fade(800);
        expect(() => s.destroy()).not.toThrow();
        await flush();
        expect(count(r, "end")).toBe(1);
        expect(r.running()).toBe(false);
        if (method !== "loadStill" && method !== "backdrop") expect(count(r, "release")).toBe(1);
        if (method === "backdrop") expect(count(r, "loadStill:5")).toBe(1);
      });
      it(`${method} ${mode}s: take with art and destroy at rest do not throw`, async () => {
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const r = make({ breakAt: { method, mode } });
        const s = await create(r);
        expect(() => s.take(r.handover({ art: art(1) }))).not.toThrow();
        await flush();
        expect(() => s.destroy()).not.toThrow();
        await flush();
        expect(count(r, "end")).toBe(1);
        expect(count(r, "release")).toBe(1);
      });
    }
  }
});
