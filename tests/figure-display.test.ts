import { afterEach, describe, expect, it, vi } from "vitest";
import { figureRig } from "./helpers/figure-rig";
import { placementApi, micro, shown, TRIO } from "./helpers/figure-api";

// #107 AC 2, 3, 5, 6, 7 and 10 on FigureDisplay (src/game/figure-display.ts): the loads, the fades,
// the held figures, the late and failed files, the cover of a round. Fake loader, fake frame
// clock, fake task yield; the plan of the pictures is the real one (figure-plan, real placements).

afterEach(() => vi.restoreAllMocks());

const TRIO_KEYS = ["mira", "lili", "dani"];

// The paint order is the business of the plan tests (tests/figure-plan.test.ts, mocked scenes). The
// feet lines of the real scenes are tuned by eye, so these cases compare in cast order instead.
const rank = (e: string): number => TRIO_KEYS.indexOf(e);
const inCast = <T extends { spec: { entry: string } }>(xs: readonly T[]): T[] =>
  [...xs].sort((a, b) => rank(a.spec.entry) - rank(b.spec.entry));

describe("AC 2: a cast is drawn in front of its own backdrop, in one fade", () => {
  it("loads each figure once, then fades the group in over 300 ms to alpha 1", async () => {
    const r = await figureRig();
    expect(r.FADE).toBe(300);
    r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
    await micro();
    expect(r.loads.map((s) => s.file).sort((a, b) => rank(a) - rank(b))).toEqual(TRIO_KEYS);
    expect(r.loads.map((s) => s.look)).toEqual(["worn", "worn", "worn"]);
    expect(r.clock.running).toBe(true);
    r.clock.run(r.FADE / 2);
    for (const f of r.last()) {
      expect(f.alpha).toBeGreaterThan(0.3);
      expect(f.alpha).toBeLessThan(0.7);
    }
    r.clock.run(r.FADE);
    expect(inCast(r.last()).map((f) => [f.spec.entry, f.alpha])).toEqual([
      ["mira", 1],
      ["lili", 1],
      ["dani", 1],
    ]);
    expect(r.violations).toEqual([]);
  });

  it("draws the figures with the placements of the scene", async () => {
    const { PLACEMENTS } = await placementApi();
    const r = await figureRig();
    r.d.want("wood_path", shown(TRIO, "mended"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(inCast(r.last()).map((f) => f.spec.entry)).toEqual(TRIO_KEYS);
    for (const f of r.last()) expect(f.spec.place).toEqual(PLACEMENTS.wood_path?.[f.spec.entry]);
  });

  it("alpha rises and never falls during the fade, and the clock runs only during it", async () => {
    const r = await figureRig();
    expect(r.clock.starts).toBe(0);
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    expect(r.clock.starts).toBe(1);
    r.clock.run(r.FADE * 2);
    for (const art of r.created) {
      const a = r.series(art);
      expect(a.length).toBeGreaterThan(3);
      expect([...a].sort((x, y) => x - y)).toEqual(a);
    }
    expect(r.clock.running).toBe(false);
    expect(r.clock.stops).toBe(1);
  });

  it("the same scene, cast and look again does nothing: no load, no frame, no clock", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const marks = [r.loads.length, r.frames.length, r.clock.starts];
    r.d.want("cabin", shown([...TRIO]), r.own(true));
    r.d.want("cabin", { cast: [...TRIO], look: "worn" }, r.own(true));
    await micro();
    expect([r.loads.length, r.frames.length, r.clock.starts]).toEqual(marks);
  });

  it("the same want during the fade does not restart or disturb it", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE / 2);
    const starts = r.clock.starts;
    const before = r.last().map((f) => f.alpha);
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    expect(r.clock.starts).toBe(starts);
    expect(r.loads).toHaveLength(3);
    r.clock.run(r.FADE);
    for (const [i, f] of r.last().entries()) {
      expect(f.alpha).toBe(1);
      expect(f.alpha).toBeGreaterThanOrEqual(before[i] as number);
    }
  });

  it("no scene and no cast draw nothing and load nothing", async () => {
    const r = await figureRig();
    r.d.want(undefined, shown(TRIO), r.own(true));
    r.d.want("cabin", undefined, r.own(true));
    r.d.want("cabin", shown([]), r.own(true));
    await micro();
    expect(r.loads).toEqual([]);
    expect(r.visible()).toEqual([]);
    expect(r.clock.starts).toBe(0);
  });
});

describe("AC 5: the picture never makes anyone wait", () => {
  it("want returns at once, even when the backdrop is still pending", async () => {
    const r = await figureRig();
    const never = new Promise<boolean>(() => undefined);
    const out: unknown = r.d.want("cabin", shown(TRIO), never);
    expect(out).toBeUndefined();
    await micro();
    expect(r.loads).toEqual([]);
  });

  it("waits for the backdrop of its own scene and then loads", async () => {
    const r = await figureRig();
    let open!: (v: boolean) => void;
    const own = new Promise<boolean>((resolve) => (open = resolve));
    r.d.want("cabin", shown(TRIO), own);
    await micro();
    expect(r.loads).toHaveLength(0);
    open(true);
    await micro();
    expect(r.loads).toHaveLength(3);
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
  });

  it("with the fallback picture or the flat colour no figure is loaded or drawn", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(false));
    await micro();
    expect(r.loads).toEqual([]);
    expect(r.frames.flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual([]);
    expect(r.clock.starts).toBe(0);
  });

  it("a backdrop promise that rejects is the same as false and does not throw", async () => {
    const r = await figureRig();
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    r.d.want("cabin", shown(TRIO), Promise.reject(new Error("backdrop failed")));
    await micro();
    expect(r.loads).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it(
    "the group joins only when all of it has " + "settled: nothing shows while one is late",
    async () => {
      const r = await figureRig({ hold: true });
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      expect(r.pendingLoads()).toBe(1);
      expect(r.clock.starts).toBe(0);
      expect(r.visible()).toEqual([]);
      await r.land();
      expect(r.loads).toHaveLength(3);
      expect(r.clock.starts).toBe(1);
      r.clock.run(r.FADE * 2);
      expect(r.visible()).toHaveLength(3);
    },
  );

  it(
    "a figure that fails to load: the others " + "join, nothing throws, only the console warns",
    async () => {
      const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const r = await figureRig({ fail: ["dani"] });
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(inCast(r.last()).map((f) => f.spec.entry)).toEqual(["mira", "lili"]);
      expect(r.last().every((f) => f.alpha === 1)).toBe(true);
      expect(r.loads.filter((s) => s.file === "dani")).toHaveLength(1);
      expect(err).not.toHaveBeenCalled();
      expect(r.violations).toEqual([]);
    },
  );

  it("when every figure fails, nothing shows, no fade runs and nothing throws", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await figureRig({ fail: ["mira", "lili", "dani"] });
    expect(() => r.d.want("cabin", shown(TRIO), r.own(true))).not.toThrow();
    await micro();
    expect(r.visible()).toEqual([]);
    expect(r.clock.running).toBe(false);
  });

  it("a failed figure does not spoil the next cast", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await figureRig({ fail: ["dani"] });
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    r.fail.clear();
    r.d.want("cabin", shown(["mira", "lili"]), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(inCast(r.visible()).map((a) => a.spec.entry)).toEqual(["mira", "lili"]);
  });
});

describe(
  "AC 9: one figure per task, one raster " + "per figure, the released ones released once",
  () => {
    it("a trio is never loaded in one task: the next load waits for nextTask()", async () => {
      const r = await figureRig({ gated: true });
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      let given = 0;
      while (r.loads.length < 3 && given < 10) {
        expect(r.loads.length, "loads started before the next task was given").toBeLessThanOrEqual(
          1 + given,
        );
        await r.task();
        given++;
      }
      expect(r.loads).toHaveLength(3);
      expect(r.taskCalls).toBeGreaterThanOrEqual(2);
      // the invariant in the other direction: with no task given, no second load starts
      const r2 = await figureRig({ gated: true });
      r2.d.want("cabin", shown(TRIO), r2.own(true));
      await micro();
      expect(r2.loads.length).toBeLessThanOrEqual(1);
    });

    it("only the look in use is loaded, once per figure, for a new look too", async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO, "gaunt"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.loads.map((s) => s.look)).toEqual(["gaunt", "gaunt", "gaunt"]);
      expect(new Set(r.loads.map((s) => s.file)).size).toBe(3);
    });

    it("every art made is released exactly once by the end, none while it is visible", async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      r.d.want("cabin", shown(["mira"]), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      r.d.want("wood_path", shown(TRIO, "mended"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      await r.drain();
      expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
      expect(r.violations).toEqual([]);
    });
  },
);

describe("AC 3: the cast changes inside one scene", () => {
  it(
    "when only Lili leaves, Mira and Dani keep " + "their art and alpha 1 and Lili fades out",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const [mira, lili, dani] = inCast(r.visible());
      const mark = r.frames.length;
      r.d.want("cabin", shown(["mira", "dani"]), r.own(true));
      await micro();
      expect(r.loads).toHaveLength(3);
      r.clock.run(r.FADE / 2);
      expect(r.alphaOf(lili as never)).toBeGreaterThan(0.3);
      expect(r.alphaOf(lili as never)).toBeLessThan(0.7);
      r.clock.run(r.FADE * 2);
      expect(r.series(mira as never, mark).every((a) => a === 1)).toBe(true);
      expect(r.series(dani as never, mark).every((a) => a === 1)).toBe(true);
      expect(inCast(r.visible())).toEqual([mira, dani]);
      expect(r.released).toEqual([lili]);
      expect(r.violations).toEqual([]);
    },
  );

  it("figures that join and figures that leave fade over the same 300 ms", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(["mira"]), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const mark = r.frames.length;
    r.d.want("cabin", shown(["lili", "dani"]), r.own(true));
    await micro();
    r.clock.run(r.FADE / 2);
    const mira = r.created[0] as never;
    const joined = r.last().filter((f) => f.spec.entry !== "mira");
    expect(joined).toHaveLength(2);
    for (const f of joined) {
      expect(f.alpha + (r.alphaOf(mira) ?? 0)).toBeGreaterThan(0.8);
      expect(f.alpha + (r.alphaOf(mira) ?? 0)).toBeLessThan(1.2);
    }
    r.clock.run(r.FADE * 2);
    expect(inCast(r.visible()).map((a) => a.spec.entry)).toEqual(["lili", "dani"]);
    expect(r.series(mira, mark).length).toBeGreaterThan(3);
    expect(r.alphaOf(mira) ?? 0).toBe(0);
    expect(r.released).toEqual([mira]);
  });

  it(
    "a figure with the same file and placement but " +
      "another look is another figure: it crossfades",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const old = r.visible();
      r.d.want("cabin", shown(TRIO, "mended"), r.own(true));
      await micro();
      expect(r.loads).toHaveLength(6);
      r.clock.run(r.FADE * 2);
      expect(r.visible().every((a) => !old.includes(a))).toBe(true);
      expect(r.visible().map((a) => a.spec.look)).toEqual(["mended", "mended", "mended"]);
      expect(r.released).toEqual(old);
    },
  );

  it("with reduced motion the change is a cut: no clock, the old are gone at once", async () => {
    const r = await figureRig({ reduced: true });
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    expect(r.clock.starts).toBe(0);
    expect(r.last().map((f) => f.alpha)).toEqual([1, 1, 1]);
    const lili = inCast(r.visible())[1];
    r.d.want("cabin", shown(["mira", "dani"]), r.own(true));
    await micro();
    expect(r.clock.starts).toBe(0);
    expect(inCast(r.visible()).map((a) => a.spec.entry)).toEqual(["mira", "dani"]);
    expect(r.last().every((f) => f.alpha === 1)).toBe(true);
    expect(r.released).toEqual([lili]);
    expect(r.violations).toEqual([]);
  });

  it(
    "a figure on its way out that is wanted " + "again turns round and is not loaded again",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const lili = inCast(r.visible())[1] as never;
      r.d.want("cabin", shown(["mira", "dani"]), r.own(true));
      await micro();
      r.clock.run(r.FADE / 2);
      const half = r.alphaOf(lili) as number;
      expect(half).toBeGreaterThan(0.2);
      expect(half).toBeLessThan(0.8);
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.loads).toHaveLength(3);
      expect(r.released).toEqual([]);
      expect(r.visible()).toContain(lili);
      expect(r.alphaOf(lili)).toBe(1);
      expect(r.violations).toEqual([]);
    },
  );
});

describe("AC 10: Patch joins, leaves or swaps without the family blinking", () => {
  // #104: Patch (dog) has a file and rows now, so he is loaded and faded on his own; the family
  // is never loaded again and stays at alpha 1 in every frame. dog_sleep has no file in this rig
  // (FILES of the helper), so the sleeping Patch is still skipped here.
  const patchOwn = [
    { name: "the naming line", from: TRIO, to: [...TRIO, "dog"], loads: ["dog"], gone: false },
    {
      name: "the gate line",
      from: ["family_walk"],
      to: ["family_walk", "dog"],
      loads: ["dog"],
      gone: false,
    },
    {
      name: "Patch swapped",
      from: ["family_huddle", "dog"],
      to: ["family_huddle", "dog_sleep"],
      loads: [],
      gone: true,
    },
    { name: "Patch removed", from: [...TRIO, "dog"], to: TRIO, loads: [], gone: true },
  ];
  for (const c of patchOwn) {
    it(`${c.name}: only Patch's own files load and fade, the family stays at 1`, async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(c.from as never, "mended"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const family = r.visible().filter((a) => a.spec.file !== "dog");
      expect(family, "the family is on screen").toHaveLength(3);
      const loaded = r.loads.length;
      const from = r.frames.length;
      r.d.want("cabin", shown(c.to as never, "mended"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.loads.slice(loaded).map((s) => s.file)).toEqual(c.loads);
      for (const a of family) expect(r.series(a, from).every((x) => x === 1)).toBe(true);
      const dog = r.visible().some((a) => a.spec.file === "dog");
      expect(dog, "Patch on screen at the end").toBe(!c.gone);
      expect(r.visible().filter((a) => a.spec.file !== "dog")).toEqual(family);
      expect(r.released.filter((a) => family.includes(a))).toEqual([]);
      expect(r.violations).toEqual([]);
    });
  }

  it("the sleeping Patch without a file: no load, no frame, no clock, no release", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(["family_huddle"], "mended"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const marks = [r.loads.length, r.frames.length, r.clock.starts, r.released.length];
    r.d.want("cabin", shown(["family_huddle", "dog_sleep"], "mended"), r.own(true));
    await micro();
    expect([r.loads.length, r.frames.length, r.clock.starts, r.released.length]).toEqual(marks);
    expect(r.visible()).toHaveLength(3);
  });

  it(
    "a family figure whose look is read again " + "would fade (the rule is in the held look)",
    async () => {
      // The control: the display does fade a changed look, so "nothing happens" above is the
      // work of the held look and the plan, not of a display that ignores everything.
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const marks = r.loads.length;
      r.d.want("cabin", shown([...TRIO, "dog"], "mended"), r.own(true));
      await micro();
      expect(r.loads.length).toBeGreaterThan(marks);
    },
  );
});

describe("AC 6: reset and a scene change while files are loading", () => {
  it(
    "reset while loading: files that land " + "later are released unseen, nothing is drawn",
    async () => {
      const r = await figureRig({ hold: true });
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      expect(r.pendingLoads()).toBeGreaterThan(0);
      r.d.reset();
      await r.land();
      expect(r.frames.flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual([]);
      expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
      expect(r.clock.running).toBe(false);
      expect(r.violations).toEqual([]);
    },
  );

  it("reset removes what is on screen at once, releases it and stops the clock", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    r.d.reset();
    await micro();
    expect(r.visible()).toEqual([]);
    expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
    r.clock.run(r.FADE);
    expect(r.visible()).toEqual([]);
  });

  it("reset in the middle of a fade stops the clock and releases every art once", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE / 2);
    r.d.reset();
    await micro();
    expect(r.clock.running).toBe(false);
    expect(r.visible()).toEqual([]);
    expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
    expect(r.violations).toEqual([]);
  });

  it("a want after the reset works as the first one", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    r.d.reset();
    await micro();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
    expect(r.loads).toHaveLength(6);
  });

  it("a backdrop promise of the old game that resolves after the reset loads nothing", async () => {
    const r = await figureRig();
    let open!: (v: boolean) => void;
    r.d.want("cabin", shown(TRIO), new Promise<boolean>((resolve) => (open = resolve)));
    await micro();
    r.d.reset();
    open(true);
    await micro();
    expect(r.loads).toEqual([]);
    expect(r.visible()).toEqual([]);
  });

  it("a load that fails after the reset is no error", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = await figureRig({ hold: true });
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.d.reset();
    r.fail.add("mira");
    await r.land();
    expect(err).not.toHaveBeenCalled();
    expect(r.visible()).toEqual([]);
  });

  it(
    "a scene change while loading: the old files " +
      "are released unseen, only the new scene shows",
    async () => {
      const { PLACEMENTS } = await placementApi();
      const r = await figureRig({ hold: true });
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.d.want("wood_path", shown(TRIO, "mended"), r.own(true));
      await r.land();
      r.clock.run(r.FADE * 2);
      const at = (scene: string) => (a: (typeof r.created)[number]) =>
        JSON.stringify(a.spec.place) === JSON.stringify(PLACEMENTS[scene]?.[a.spec.entry]);
      const old = r.created.filter(at("cabin"));
      const fresh = r.created.filter(at("wood_path"));
      expect(fresh).toHaveLength(3);
      expect(r.visible()).toEqual(fresh);
      expect(r.last().every((f) => f.spec.look === "mended")).toBe(true);
      for (const a of old) expect(r.released).toContain(a);
      for (const a of fresh) expect(r.released).not.toContain(a);
      expect(r.frames.flatMap((f) => f.figures).filter((f) => old.includes(f.art))).toEqual([]);
      expect(r.violations).toEqual([]);
    },
  );

  it("the latest want wins: an older one that lands late is released and never drawn", async () => {
    const r = await figureRig({ hold: true });
    r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.d.want("cabin", shown(["mira"], "mended"), r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible().map((a) => [a.spec.entry, a.spec.look])).toEqual([["mira", "mended"]]);
    expect(r.frames.flatMap((f) => f.figures).filter((f) => f.spec.look === "worn")).toEqual([]);
    await r.drain();
    expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
    expect(r.violations).toEqual([]);
  });
});

describe("AC 3 and 6: the scene changes while figures are on screen", () => {
  it("the old figures stay with the old picture until the new picture starts to show", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    const old = r.visible();
    const marks = [r.loads.length, r.frames.length];
    let open!: (v: boolean) => void;
    r.d.want("wood_path", shown(TRIO, "mended"), new Promise<boolean>((res) => (open = res)));
    await micro();
    expect([r.loads.length, r.frames.length]).toEqual(marks);
    expect(r.visible()).toEqual(old);
    expect(r.released).toEqual([]);
    open(true);
    await micro();
    expect(r.loads).toHaveLength(6);
    r.clock.run(r.FADE * 2);
    expect(r.visible().every((a) => !old.includes(a))).toBe(true);
    expect(r.visible()).toHaveLength(3);
    expect(r.released).toEqual(old);
    expect(r.violations).toEqual([]);
  });

  it(
    "the old figures start to fade once the new " +
      "picture shows, also when the new ones never load",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const old = r.visible();
      expect(old).toHaveLength(3);
      r.setHold(true);
      const mark = r.frames.length;
      r.d.want("wood_path", shown(TRIO, "mended"), r.own(true));
      await micro();
      expect(r.pendingLoads()).toBeGreaterThan(0);
      expect(r.clock.running).toBe(true);
      r.clock.run(r.FADE / 2);
      for (const a of old) {
        const alpha = r.alphaOf(a) as number;
        expect(alpha).toBeGreaterThan(0);
        expect(alpha).toBeLessThan(1);
      }
      r.clock.run(r.FADE * 2);
      expect(r.pendingLoads()).toBeGreaterThan(0);
      expect(r.visible()).toEqual([]);
      for (const a of old) {
        expect(r.released).toContain(a);
        const s = r.series(a, mark);
        expect([...s].sort((x, y) => y - x)).toEqual(s);
      }
      await r.land();
      r.clock.run(r.FADE * 2);
      expect(r.visible()).toHaveLength(3);
      expect(r.violations).toEqual([]);
    },
  );

  it(
    "when the new scene shows a fallback " + "picture the old figures leave and none join",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const old = r.visible();
      r.d.want("wood_path", shown(TRIO), r.own(false));
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.visible()).toEqual([]);
      expect(r.loads).toHaveLength(3);
      expect(r.released).toEqual(old);
    },
  );

  it("a scene without a cast (a tag with no cast) lets the old figures go", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    r.d.want("wood_path", undefined, r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toEqual([]);
    expect(r.released).toHaveLength(3);
  });
});

describe("AC 7: a round hides the figures and the story brings them back", () => {
  it(
    "cover(true) draws nothing at once, keeps " + "the textures, and cover(false) fades them in",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const before = r.visible();
      r.d.cover(true);
      await micro();
      expect(r.visible()).toEqual([]);
      expect(r.released).toEqual([]);
      expect(r.clock.running).toBe(false);
      r.d.cover(false);
      await micro();
      expect(r.clock.running).toBe(true);
      r.clock.run(r.FADE / 2);
      for (const f of r.last()) {
        expect(f.alpha).toBeGreaterThan(0.3);
        expect(f.alpha).toBeLessThan(0.7);
      }
      r.clock.run(r.FADE * 2);
      expect(r.visible()).toEqual(before);
      expect(r.last().every((f) => f.alpha === 1)).toBe(true);
      expect(r.loads).toHaveLength(3);
      expect(r.violations).toEqual([]);
    },
  );

  it("with reduced motion the figures come back in one cut", async () => {
    const r = await figureRig({ reduced: true });
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.d.cover(true);
    expect(r.visible()).toEqual([]);
    r.d.cover(false);
    await micro();
    expect(r.clock.starts).toBe(0);
    expect(r.visible()).toHaveLength(3);
    expect(r.last().every((f) => f.alpha === 1)).toBe(true);
  });

  it("cover during a fade stops the fade and draws nothing", async () => {
    const r = await figureRig();
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE / 2);
    r.d.cover(true);
    await micro();
    expect(r.visible()).toEqual([]);
    expect(r.clock.running).toBe(false);
  });

  it("a cast wanted while covered shows only after cover(false)", async () => {
    const r = await figureRig();
    r.d.cover(true);
    r.d.want("cabin", shown(TRIO), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.frames.flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual([]);
    r.d.cover(false);
    await micro();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
  });

  it(
    "cover twice is the same as once, and " + "cover(false) without a cover changes nothing",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      const n = r.frames.length;
      r.d.cover(false);
      await micro();
      expect(r.frames.length).toBe(n);
      expect(r.clock.starts).toBe(1);
      r.d.cover(true);
      r.d.cover(true);
      r.d.cover(false);
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.visible()).toHaveLength(3);
      expect(r.violations).toEqual([]);
    },
  );

  it(
    "a reset while covered leaves nothing behind: " + "cover(false) afterwards shows no old figure",
    async () => {
      const r = await figureRig();
      r.d.want("cabin", shown(TRIO), r.own(true));
      await micro();
      r.clock.run(r.FADE * 2);
      r.d.cover(true);
      r.d.reset();
      r.d.cover(false);
      await micro();
      r.clock.run(r.FADE * 2);
      expect(r.visible()).toEqual([]);
      expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
    },
  );
});

// Round 2 (#107): the one fade is shared by every figure, so every order of changes must keep each
// figure's alpha continuous and falling while it leaves.
const STEP = 0.1;
const smooth = (s: number[]): boolean =>
  s.every((a, i) => i === 0 || Math.abs(a - (s[i - 1] as number)) <= STEP);
const risesAfterFalling = (s: number[]): boolean => {
  let fell = false;
  for (let i = 1; i < s.length; i++) {
    const d = (s[i] as number) - (s[i - 1] as number);
    if (d < -1e-9) fell = true;
    else if (d > 1e-9 && fell) return true;
  }
  return false;
};

type Rig = Awaited<ReturnType<typeof figureRig>>;

describe("round 2: the shared fade in every order of changes", () => {
  const settled = async (opts = {}): Promise<Rig> => {
    const r = await figureRig(opts);
    r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 2);
    return r;
  };
  const settledHeld = async (opts = {}): Promise<Rig> => {
    const r = await settled(opts);
    r.setHold(true);
    return r;
  };
  const sound = (r: Rig, from: number): void => {
    for (const a of r.created) {
      const s = r.series(a, from);
      expect(risesAfterFalling(s), "art " + a.n + " rises while leaving: " + s).toBe(false);
      expect(smooth(s), "art " + a.n + " jumps: " + s).toBe(true);
    }
    expect(r.violations).toEqual([]);
  };

  it("a scene change in a look fade (held loads): nothing rises while leaving", async () => {
    const r = await settled();
    const old = r.visible();
    const mark = r.frames.length;
    r.d.want("cabin", shown(TRIO, "mended"), r.own(true));
    await r.land();
    r.clock.run(r.FADE * 0.4);
    r.setHold(true);
    r.d.want("wood_path", shown(TRIO, "mended"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual([]);
    for (const a of old) expect(risesAfterFalling(r.series(a, mark))).toBe(false);
    sound(r, mark);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
    sound(r, mark);
  });

  it("a scene change in a cast change (held loads): nothing rises while leaving", async () => {
    const r = await settled();
    const mark = r.frames.length;
    r.d.want("cabin", shown(["mira"], "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 0.4);
    r.setHold(true);
    r.d.want("wood_path", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual([]);
    sound(r, mark);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
    sound(r, mark);
  });

  it("a second scene change during the first scene fade keeps every alpha falling", async () => {
    const r = await settledHeld();
    const old = r.visible();
    const mark = r.frames.length;
    r.d.want("wood_path", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 0.4);
    r.d.want("wood_clearing", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual([]);
    for (const a of old) expect(r.released).toContain(a);
    sound(r, mark);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(1);
    expect(r.visible().every((a) => r.released.indexOf(a) < 0)).toBe(true);
    sound(r, mark);
  });

  it("a look change with held loads keeps the old figures until the new are ready", async () => {
    const r = await settled();
    const old = r.visible();
    r.setHold(true);
    const mark = r.frames.length;
    r.d.want("cabin", shown(TRIO, "mended"), r.own(true));
    await micro();
    expect(r.pendingLoads()).toBeGreaterThan(0);
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual(old);
    expect(r.last().every((f) => f.alpha === 1)).toBe(true);
    expect(r.released).toEqual([]);
    expect(r.clock.running).toBe(false);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible().every((a) => !old.includes(a))).toBe(true);
    expect(r.visible()).toHaveLength(3);
    expect(r.released).toEqual(old);
    sound(r, mark);
  });

  it("a cast change with held loads keeps the old figures until the new are ready", async () => {
    const r = await settled();
    const old = r.visible();
    r.setHold(true);
    r.d.want("cabin", shown(["mira", "lili"], "mended"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual(old);
    expect(r.released).toEqual([]);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(2);
    expect(r.violations).toEqual([]);
  });

  it("going back to the old scene mid-fade brings the figures back without a jump", async () => {
    const r = await settledHeld();
    const old = r.visible();
    const mark = r.frames.length;
    r.d.want("wood_path", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 0.5);
    const mid = r.last().map((f) => f.alpha);
    expect(mid.every((a) => a < 1 && a > 0)).toBe(true);
    r.d.want("cabin", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual(old);
    expect(r.last().every((f) => f.alpha === 1)).toBe(true);
    expect(r.released).toEqual([]);
    await r.land();
    expect(r.visible()).toEqual(old);
    expect(smooth(old.flatMap((a) => r.series(a, mark)))).toBe(true);
    expect(r.violations).toEqual([]);
  });

  it("a cover in a scene fade releases the leaving figures and shows nothing", async () => {
    const r = await settledHeld();
    const old = r.visible();
    r.d.want("wood_path", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 0.4);
    r.d.cover(true);
    const mark = r.frames.length;
    await r.land();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual([]);
    for (const a of old) expect(r.released).toContain(a);
    expect(r.clock.running).toBe(false);
    r.d.cover(false);
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toHaveLength(3);
    expect(r.visible().every((a) => !old.includes(a))).toBe(true);
    expect(
      r.frames
        .slice(mark)
        .flatMap((f) => f.figures)
        .filter((f) => old.includes(f.art)),
    ).toEqual([]);
    expect(r.violations).toEqual([]);
  });

  it("a scene change while covered: old released once, new fade in after", async () => {
    const r = await settledHeld();
    const old = r.visible();
    r.d.cover(true);
    r.d.want("wood_path", shown(TRIO, "worn"), r.own(true));
    await r.land();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toEqual([]);
    for (const a of old) expect(r.released.filter((x) => x === a)).toHaveLength(1);
    r.d.cover(false);
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible()).toHaveLength(3);
    expect(r.visible().every((a) => !r.released.includes(a))).toBe(true);
    expect(r.violations).toEqual([]);
  });

  it("a cover that ends during a fade out starts no figure that left", async () => {
    const r = await settled();
    const old = r.visible();
    r.d.want("wood_path", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.clock.run(r.FADE * 0.4);
    r.d.cover(true);
    r.d.cover(false);
    await micro();
    r.clock.run(r.FADE * 3);
    expect(r.visible().every((a) => !old.includes(a))).toBe(true);
    expect(r.visible()).toHaveLength(3);
    expect(r.violations).toEqual([]);
  });

  it("reduced motion: a scene change cuts the old figures out and the new ones in", async () => {
    const r = await settledHeld({ reduced: true });
    const old = r.visible();
    expect(old).toHaveLength(3);
    r.d.want("wood_path", shown(TRIO, "worn"), r.own(true));
    await micro();
    expect(r.visible()).toEqual([]);
    for (const a of old) expect(r.released).toContain(a);
    await r.land();
    expect(r.visible()).toHaveLength(3);
    expect(r.last().every((f) => f.alpha === 1)).toBe(true);
    expect(r.clock.starts).toBe(0);
    expect(r.violations).toEqual([]);
  });

  it("reduced motion: a same-scene look change with held loads swaps in one cut", async () => {
    const r = await settled({ reduced: true });
    const old = r.visible();
    r.setHold(true);
    r.d.want("cabin", shown(TRIO, "mended"), r.own(true));
    await micro();
    expect(r.visible()).toEqual(old);
    await r.land();
    expect(r.visible().every((a) => !old.includes(a))).toBe(true);
    expect(r.visible()).toHaveLength(3);
    expect(r.last().every((f) => f.alpha === 1)).toBe(true);
    expect(r.released).toEqual(old);
    expect(r.clock.starts).toBe(0);
    expect(r.violations).toEqual([]);
  });
});

describe("reduced motion: the old figures stay until every new file has settled", () => {
  const emptyFrames = (r: Rig, mark: number): number =>
    r.frames.slice(mark).filter((f) => f.figures.every((x) => x.alpha === 0)).length;
  const leftBehind = (r: Rig, old: Rig["created"]): Rig["created"] =>
    old.filter((a) => r.visible().includes(a) === r.released.includes(a));
  const cart = async (opts: { fail?: ("lili" | "dani")[] } = {}): Promise<Rig> => {
    const r = await figureRig({ reduced: true, ...opts });
    r.d.want("cart_camp", shown(["mira", "lili"], "worn"), r.own(true));
    await micro();
    return r;
  };

  it("the change stays a cut, with no clock, even when the loads land one by one", async () => {
    const r = await figureRig({ reduced: true, gated: true });
    r.d.want("cart_camp", shown(["mira", "lili"], "worn"), r.own(true));
    for (let i = 0; i < 4; i++) await r.task();
    await r.land();
    const old = r.visible();
    expect(old).toHaveLength(2);
    r.setHold(true);
    const mark = r.frames.length;
    r.d.want("cart_camp", shown(TRIO, "mended"), r.own(true));
    for (let i = 0; i < 6; i++) {
      await r.task();
      await r.land();
      expect(emptyFrames(r, mark)).toBe(0);
    }
    expect(r.visible()).toHaveLength(3);
    expect(leftBehind(r, old)).toEqual([]);
    expect(r.clock.starts).toBe(0);
    expect(r.violations).toEqual([]);
  });

  it("a figure that fails to load: the held ones swap in, the failed one is left out", async () => {
    const r = await figureRig({ reduced: true, fail: ["lili"] });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    r.d.want("cart_camp", shown(TRIO, "worn"), r.own(true));
    await micro();
    const old = r.visible();
    expect(old.map((a) => a.spec.entry).sort()).toEqual(["dani", "mira"]);
    r.setHold(true);
    const mark = r.frames.length;
    r.d.want("cart_camp", shown(TRIO, "mended"), r.own(true));
    await micro();
    expect(r.pendingLoads()).toBeGreaterThan(0);
    expect(r.visible()).toEqual(old);
    expect(r.released).toEqual([]);
    await r.land();
    expect(emptyFrames(r, mark)).toBe(0);
    expect(
      r
        .visible()
        .map((a) => a.spec.entry)
        .sort(),
    ).toEqual(["dani", "mira"]);
    expect(leftBehind(r, old)).toEqual([]);
    expect(r.released).toEqual(old);
    expect(r.clock.starts).toBe(0);
    expect(r.violations).toEqual([]);
  });

  it("when every new figure fails, no old figure is left behind and nothing throws", async () => {
    const r = await cart();
    const old = r.visible();
    r.fail.add("mira");
    r.fail.add("lili");
    r.fail.add("dani");
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    r.setHold(true);
    r.d.want("cart_camp", shown(TRIO, "mended"), r.own(true));
    await micro();
    await r.land();
    expect(r.visible()).toEqual([]);
    expect(r.released).toEqual(old);
    expect(r.violations).toEqual([]);
  });

  it("a newer want while files are held: the old figures stay, the last want wins", async () => {
    const r = await cart();
    const old = r.visible();
    r.setHold(true);
    const mark = r.frames.length;
    r.d.want("cart_camp", shown(TRIO, "worn"), r.own(true));
    await micro();
    r.d.want("cart_camp", shown(["mira", "dani"], "worn"), r.own(true));
    await micro();
    expect(r.visible()).toEqual(old);
    await r.land();
    expect(emptyFrames(r, mark)).toBe(0);
    expect(
      r
        .visible()
        .map((a) => a.spec.entry)
        .sort(),
    ).toEqual(["dani", "mira"]);
    expect(leftBehind(r, old)).toEqual([]);
    await r.drain();
    expect(r.violations).toEqual([]);
  });
});
