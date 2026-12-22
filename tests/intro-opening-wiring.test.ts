import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasOpening, makeWiring, settle, type PicMethod } from "./helpers/main-rig";
import { cache, control, loadLog, resetPixi, unloadLog } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// Issue #19, owner decision of 2026-12-11 (addendum 2): picture 5 (the family) stays over
// cart_camp after the intro until choice P0-1 is answered. The real SceneDisplay, scene layer,
// intro stage, story view, introFlow, startIntro and OpeningStill, wired as in src/main.ts, on the
// strict Pixi fake (real cache rules, a render with a destroyed texture throws, real resize
// listeners). Expected everywhere: one load and exactly one release of picture 5 per game, live
// textures, and nothing left behind: no container, no resize listener, no frame clock.

vi.setConfig({ testTimeout: 60000 });

beforeEach(() => resetPixi());

type Wiring = ReturnType<typeof makeWiring>;
type Sprites = ReturnType<Wiring["sprites"]>;
const is5 = (u: string): boolean => /beat_5\.svg/.test(u);
const five = (w: Wiring): Sprites => w.sprites().filter((s) => is5(s.url));
const live5 = (w: Wiring): Sprites => five(w).filter((s) => !s.destroyed && s.visible);
const shownOf = (w: Wiring, re: RegExp): Sprites =>
  w.sprites().filter((s) => re.test(s.url) && !s.destroyed && s.visible);
const loads5 = (): number => loadLog.filter(is5).length;
const unloads5 = (): number => unloadLog.filter(is5).length;
const cached5 = (): boolean => Object.keys(cache).some(is5);
const cachedStills14 = (): string[] => Object.keys(cache).filter((u) => /beat_[1-4]\.svg/.test(u));

/** Plays to the first choice P0-1 and lets the picture settle in. */
async function reach(w: Wiring, how: "full" | "white" | 1 | 2 | 3 | 4 | 5 = "full"): Promise<void> {
  w.startGame();
  if (how === "full") expect(await w.until(() => w.introOver(), 70000)).toBe(true);
  else if (how === "white") {
    const inWhite = (): boolean => {
      const s = w.lastIntro();
      return s?.phase === "transition" && s.beat === 3;
    };
    expect(await w.until(inWhite, 70000)).toBe(true);
    w.intro?.skip();
  } else {
    expect(await w.toBeat(how)).toBe(true);
    if (how === 5) await w.run(2000);
    w.intro?.skip();
  }
  expect(await w.toChoice()).toBe(true);
  await w.run(700);
}

/** Reduced motion: no timer, the player moves on with Next. */
async function reachReduced(w: Wiring): Promise<void> {
  w.startGame();
  expect(await w.until(() => w.lastIntro() !== undefined, 2000)).toBe(true);
  for (let k = 0; k < 5; k++) {
    await w.run(400);
    w.intro?.advance(false);
  }
  await settle();
  expect(w.intro).toBeUndefined();
  expect(await w.toChoice()).toBe(true);
  await w.run(700);
}

/** One live, visible, fully opaque picture 5 over cart_camp, and nothing broken. */
function expectResting(w: Wiring, loads = 1): void {
  expect(w.app.renderErrors).toEqual([]);
  expect(w.sprites().filter((s) => s.destroyed)).toEqual([]);
  const f = live5(w);
  expect(f).toHaveLength(1);
  expect(f[0]?.alpha).toBe(1);
  expect(shownOf(w, /cart_camp\.svg/)).toHaveLength(1);
  expect(shownOf(w, /beat_[1-4]\.svg/)).toEqual([]);
  expect(shownOf(w, /^white$/)).toEqual([]);
  expect(loads5()).toBe(loads);
  expect(w.openingStates.at(-1)).toBe("shown");
  expect(w.runningClocks()).toBe(0);
}

/** Picture 5 is gone and everything of it is let go. */
function expectGone(w: Wiring, loads = 1): void {
  expect(w.app.renderErrors).toEqual([]);
  expect(five(w)).toEqual([]);
  expect(cached5()).toBe(false);
  expect(loads5()).toBe(loads);
  expect(unloads5()).toBe(loads);
  expect(w.openingStates.at(-1)).toBe("off");
  expect(w.openingStates.indexOf("off")).toBe(w.openingStates.length - 1);
  expect(w.runningClocks()).toBe(0);
  expect(w.app.stage.children).toHaveLength(2); // the scene and its light (#76)
  expect(w.resizeListeners()).toBe(1);
  expect(w.sprites().filter((s) => s.destroyed)).toEqual([]);
}

describe("sanity: the rig has the opening still of addendum 2", () => {
  it("src/game/opening-still.ts exists", () => {
    expect(hasOpening).toBe(true);
  });
});

describe("AC 5: the picture stays through line 5, the cart lines and P0-1", () => {
  it("full play: line 5 is over the family, then the cart lines, then P0-1; one load", async () => {
    const w = makeWiring();
    w.startGame();
    expect(await w.until(() => w.introOver(), 70000)).toBe(true);
    expect(await w.until(() => w.text() === "Line five.", 3000)).toBe(true);
    expect(live5(w)).toHaveLength(1);
    expect(shownOf(w, /cart_camp\.svg/)).toHaveLength(1);
    expect(await w.toChoice()).toBe(true);
    await w.run(700);
    expectResting(w);
    expect(w.openingStates.filter((s) => s === "shown")).toHaveLength(1);
    expect(w.openingStates).not.toContain("off");
  });

  for (const how of [1, 2, 3, 4, 5, "white"] as const) {
    it(`Skip at ${String(how)}: pictures 1 to 4 go, picture 5 is shown once at full strength`, async () => {
      const w = makeWiring();
      await reach(w, how);
      expectResting(w);
      expect(cachedStills14()).toEqual([]);
    });
  }

  it("a skip does not wait for anything: line 5 and Continue come at once", async () => {
    const w = makeWiring();
    control.hold.add("beat_5.svg");
    w.startGame();
    expect(await w.toBeat(2)).toBe(true);
    w.intro?.skip();
    expect(await w.until(() => w.text() === "Line five.", 2000)).toBe(true);
    expect(live5(w)).toEqual([]);
    w.dropGame();
    await settle();
  });

  it("a drop while cart_camp is pending after an early skip: the old game never asks for picture 5", async () => {
    const w = makeWiring();
    control.hold.add("cart_camp.svg");
    w.startGame();
    expect(await w.toBeat(2)).toBe(true);
    w.intro?.skip();
    await w.run(300);
    w.dropGame();
    await settle();
    const mark = w.mark();
    control.open("cart_camp.svg");
    await w.run(1000);
    expect(w.loadedSince(mark).filter(is5)).toEqual([]);
    expect(live5(w)).toEqual([]);
    const mark2 = w.mark();
    await reach(w, 1);
    expect(w.loadedSince(mark2).filter(is5)).toHaveLength(1);
    expectResting(w, 1);
    await w.answer(0);
    await w.run(1500);
    expectGone(w, 1);
  });

  it("the answer: the next line shows at once, the picture fades out and is released once", async () => {
    const w = makeWiring();
    await reach(w, "full");
    await w.answer(1);
    // no frame has run yet: the line does not wait for the fade
    expect(w.text()).toBe("The answer line.");
    expect(w.game.ctl.chosen).toEqual([1]);
    expect(w.openingStates.at(-1)).toBe("off");
    expect(live5(w)).toHaveLength(1);
    await w.run(200);
    const a = live5(w)[0]?.alpha ?? 0;
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(1);
    expect(w.text()).toBe("The answer line.");
    await w.run(800);
    expectGone(w);
  });

  it("the answer 0 does the same", async () => {
    const w = makeWiring();
    await reach(w, 1);
    await w.answer(0);
    await w.run(1000);
    expectGone(w);
  });

  it("a failed pick keeps the picture, and so does a failed next; the retry leaves", async () => {
    const w = makeWiring();
    await reach(w);
    w.game.ctl.failChoose = 1;
    await w.answer(0);
    await w.run(1000);
    expect(w.storyView.state.screen.kind).toBe("choice");
    expectResting(w);
    w.game.ctl.failNext = 1;
    await w.answer(0);
    await w.run(1000);
    expect(w.storyView.state.screen.kind).toBe("choice");
    expectResting(w);
    await w.answer(0);
    await w.run(1000);
    expect(w.text()).toBe("The answer line.");
    expectGone(w);
  });

  it("the old game's answer, resolving after Start a new game, does not touch the new picture", async () => {
    const w = makeWiring();
    await reach(w, 1);
    const gate = w.holdAnswer();
    await w.answer(0);
    w.dropGame();
    await settle();
    const mark = w.mark();
    await reach(w, 1);
    expectResting(w, 2);
    expect(w.loadedSince(mark).filter(is5)).toHaveLength(1);
    gate.resolve(undefined);
    await w.run(1500);
    expect(live5(w)).toHaveLength(1);
    expect(live5(w)[0]?.alpha).toBe(1);
    expect(w.app.renderErrors).toEqual([]);
  });
});

describe("AC 6: a game restored at P0-1 shows the picture without an intro", () => {
  it("one load of picture 5 over cart_camp, no still 1 to 4, no intro, the answer lets it go", async () => {
    const w = makeWiring();
    w.startRestored();
    await w.run(1500);
    expect(w.intro).toBeUndefined();
    expectResting(w);
    expect(loadLog.filter((u) => /beat_[1-4]\.svg/.test(u))).toEqual([]);
    expect(loadLog.some((u) => /wood_road/.test(u))).toBe(false);
    await w.answer(0);
    expect(w.text()).toBe("The answer line.");
    await w.run(1000);
    expectGone(w);
  });

  it("a failed pick keeps it", async () => {
    const w = makeWiring();
    w.startRestored();
    await w.run(1500);
    w.game.ctl.failChoose = 1;
    await w.answer(0);
    await w.run(800);
    expectResting(w);
  });
});

describe("AC 7: reduced motion", () => {
  it("full play: no timer, the picture comes and goes with a cut, its clock never starts", async () => {
    const w = makeWiring({ motion: false });
    await reachReduced(w);
    expectResting(w);
    expect(w.openingClockStarts()).toBe(0);
    await w.answer(0);
    await settle();
    // a cut: gone without a single frame
    expectGone(w);
    expect(w.openingClockStarts()).toBe(0);
  });

  it("restored, reduced motion: a cut in and a cut out", async () => {
    const w = makeWiring({ motion: false });
    w.startRestored();
    await w.run(1500);
    expectResting(w);
    await w.answer(1);
    await settle();
    expectGone(w);
    expect(w.openingClockStarts()).toBe(0);
  });

  it("a late picture joins as a cut", async () => {
    const w = makeWiring({ motion: false });
    control.hold.add("beat_5.svg");
    await reachReduced(w);
    expect(live5(w)).toEqual([]);
    control.open("beat_5.svg");
    await settle(6);
    expect(live5(w)).toHaveLength(1);
    expect(live5(w)[0]?.alpha).toBe(1);
    expect(w.openingClockStarts()).toBe(0);
  });
});

describe("AC 8: a picture 5 that is late, failed, or arrives after the answer", () => {
  it("late while P0-1 is open: no picture, then it joins with a fade and rests", async () => {
    const w = makeWiring();
    control.hold.add("beat_5.svg");
    await reach(w);
    expect(live5(w)).toEqual([]);
    expect(w.openingStates).not.toContain("shown");
    expect(shownOf(w, /cart_camp\.svg/)).toHaveLength(1);
    control.open("beat_5.svg");
    await w.run(1000);
    expectResting(w);
    await w.answer(0);
    await w.run(1000);
    expectGone(w);
  });

  it("late after a skip, the same", async () => {
    const w = makeWiring();
    control.hold.add("beat_5.svg");
    await reach(w, 1);
    control.open("beat_5.svg");
    await w.run(1000);
    expectResting(w);
  });

  it("arriving after the answer: never drawn, released once, nothing left", async () => {
    const w = makeWiring();
    control.hold.add("beat_5.svg");
    await reach(w);
    await w.answer(0);
    await w.run(800);
    control.open("beat_5.svg");
    let seen = false;
    await w.until(() => {
      if (live5(w).length > 0) seen = true;
      return false;
    }, 1500);
    expect(seen).toBe(false);
    expect(w.openingStates).not.toContain("shown");
    expectGone(w);
  });

  it("failed: only the backdrop shows, the story goes on, one attempt, no leftovers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const w = makeWiring();
    control.fail.add("beat_5.svg");
    await reach(w);
    expect(live5(w)).toEqual([]);
    expect(shownOf(w, /cart_camp\.svg/)).toHaveLength(1);
    expect(w.openingStates).not.toContain("shown");
    expect(loads5()).toBe(1);
    await w.answer(0);
    expect(w.text()).toBe("The answer line.");
    await w.run(1000);
    expect(w.app.renderErrors).toEqual([]);
    expect(w.app.stage.children).toHaveLength(2); // the scene and its light (#76)
    expect(w.resizeListeners()).toBe(1);
    expect(w.runningClocks()).toBe(0);
    expect(w.openingStates.at(-1)).toBe("off");
    vi.restoreAllMocks();
  });

  it("failed on a restore: the same", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const w = makeWiring();
    control.fail.add("beat_5.svg");
    w.startRestored();
    await w.run(1500);
    expect(live5(w)).toEqual([]);
    await w.answer(0);
    await w.run(800);
    expect(w.app.stage.children).toHaveLength(2); // the scene and its light (#76)
    expect(w.resizeListeners()).toBe(1);
    vi.restoreAllMocks();
  });

  it("Pixi comes late, during the intro: the picture is shown at P0-1 as usual", async () => {
    const w = makeWiring({ pixi: "late" });
    w.startGame();
    await w.run(17000);
    w.pixiArrives();
    expect(await w.until(() => w.introOver(), 70000)).toBe(true);
    expect(await w.toChoice()).toBe(true);
    await w.run(1000);
    expectResting(w);
  });

  it("Pixi comes late, after a skip, while P0-1 is open: the picture joins", async () => {
    const w = makeWiring({ pixi: "late" });
    w.startGame();
    await w.run(1500);
    w.intro?.skip();
    expect(await w.toChoice()).toBe(true);
    await w.run(500);
    expect(live5(w)).toEqual([]);
    w.pixiArrives();
    await w.run(1500);
    expectResting(w);
  });

  it("Pixi comes after the answer: nothing is drawn and nothing is left behind", async () => {
    const w = makeWiring({ pixi: "late" });
    w.startGame();
    await w.run(1500);
    w.intro?.skip();
    expect(await w.toChoice()).toBe(true);
    await w.run(700);
    await w.answer(0);
    await w.run(1500);
    w.pixiArrives();
    await w.run(2000);
    expect(w.app.renderErrors).toEqual([]);
    expect(live5(w)).toEqual([]);
    expect(w.openingStates).not.toContain("shown");
    expect(cached5()).toBe(false);
    expect(w.app.stage.children).toHaveLength(2); // the scene and its light (#76)
    expect(w.resizeListeners()).toBe(1);
    expect(w.runningClocks()).toBe(0);
  });

  it("Pixi never comes: the story goes on to the answer", async () => {
    const w = makeWiring({ pixi: "never" });
    w.startGame();
    await w.run(1000);
    w.intro?.skip();
    expect(await w.toChoice()).toBe(true);
    await w.run(700);
    await w.answer(0);
    expect(w.text()).toBe("The answer line.");
    await w.run(1000);
    expect(loadLog).toEqual([]);
  });
});

describe("Start a new game while picture 5 stays", () => {
  const states: [string, (w: Wiring) => Promise<void>][] = [
    [
      "waiting for the file",
      async (w) => {
        control.hold.add("beat_5.svg");
        await reach(w, 1);
      },
    ],
    [
      "fading in",
      async (w) => {
        control.hold.add("beat_5.svg");
        await reach(w, 1);
        control.open("beat_5.svg");
        await w.run(100);
      },
    ],
    [
      "resting",
      async (w) => {
        await reach(w, 1);
        await w.run(1000);
      },
    ],
    [
      "fading out",
      async (w) => {
        await reach(w, 1);
        await w.run(1000);
        await w.answer(0);
        await w.run(200);
      },
    ],
  ];
  for (const [name, setup] of states) {
    it(`while ${name}: it is removed at once, from the first and the second game, and a full game follows`, async () => {
      const w = makeWiring();
      for (let g = 0; g < 2; g++) {
        await setup(w);
        w.dropGame();
        // at once: only promise hops, no timer and no frame
        for (let i = 0; i < 40; i++) await Promise.resolve();
        expect(live5(w)).toEqual([]);
        expect(w.app.stage.children).toHaveLength(2); // the scene and its light (#76)
        expect(w.resizeListeners()).toBe(1);
        await settle();
        // the file that was still held lands after the drop: released unseen
        control.open("beat_5.svg");
        await w.run(500);
        expect(w.app.renderErrors).toEqual([]);
        expect(live5(w)).toEqual([]);
        expect(cached5()).toBe(false);
        expect(w.runningClocks()).toBe(0);
      }
      const mark = w.mark();
      await reach(w, 1);
      expectResting(w, loadLog.filter(is5).length);
      expect(w.loadedSince(mark).filter(is5)).toHaveLength(1);
      await w.answer(0);
      await w.run(1000);
      expect(w.app.stage.children).toHaveLength(2); // the scene and its light (#76)
      expect(w.resizeListeners()).toBe(1);
      expect(w.app.renderErrors).toEqual([]);
    });
  }

  it("a second full game after a full one: wood_road and still 1 are live, then picture 5 again", async () => {
    const w = makeWiring();
    await reach(w, "full");
    w.dropGame();
    await settle();
    w.startGame();
    await w.run(2000);
    expect(w.app.renderErrors).toEqual([]);
    expect(shownOf(w, /wood_road\.svg/)).toHaveLength(1);
    expect(shownOf(w, /beat_1\.svg/)).toHaveLength(1);
    expect(shownOf(w, /beat_5\.svg/)).toEqual([]);
    expect(w.sprites().filter((s) => s.destroyed)).toEqual([]);
    const mark = loadLog.length;
    expect(await w.until(() => w.introOver(), 70000)).toBe(true);
    expect(await w.toChoice()).toBe(true);
    await w.run(700);
    expect(loadLog.slice(mark).filter(is5)).toHaveLength(1);
    expectResting(w, 2);
  });
});

describe("AC 9: one view for the backdrop and the picture, also after a resize", () => {
  const sizes: [number, number][] = [
    [1280, 720],
    [844, 390],
    [360, 640],
    [640, 360],
  ];
  it("a resize while the picture stays: the same scale and position, no throw, listeners freed", async () => {
    const w = makeWiring();
    await reach(w, 1);
    expect(w.resizeListeners()).toBe(2);
    for (const [width, height] of sizes) {
      w.app.resize(width, height);
      await w.run(100);
      const still = live5(w)[0];
      const back = shownOf(w, /cart_camp\.svg/)[0];
      expect(still).toBeDefined();
      expect(back).toBeDefined();
      expect(still?.scale).toBeCloseTo(back?.scale ?? -1, 4);
      expect(still?.x).toBeCloseTo(back?.x ?? -1, 3);
      expect(still?.y).toBeCloseTo(back?.y ?? -1, 3);
    }
    expect(w.app.renderErrors).toEqual([]);
    await w.answer(0);
    await w.run(1000);
    expectGone(w);
  });

  it("the same after a restore", async () => {
    const w = makeWiring();
    w.startRestored();
    await w.run(1500);
    w.app.resize(844, 390);
    await w.run(100);
    const still = live5(w)[0];
    const back = shownOf(w, /cart_camp\.svg/)[0];
    expect(still?.scale).toBeCloseTo(back?.scale ?? -1, 4);
    expect(still?.x).toBeCloseTo(back?.x ?? -2, 3);
  });
});

describe("AC 11: every picture call may throw or reject", () => {
  const methods: PicMethod[] = [
    "backdrop",
    "preload",
    "loadStill",
    "releaseStill",
    "draw",
    "settle",
    "end",
  ];
  // The full play takes long; it runs for the calls that the hand-over and the picture use.
  const fullToo: PicMethod[] = ["loadStill", "releaseStill", "draw", "end"];
  for (const method of methods) {
    for (const mode of ["throw", "reject"] as const) {
      for (const how of ["skip", "full"] as const) {
        if (how === "full" && !(mode === "throw" && fullToo.includes(method))) continue;
        // draw returns nothing: a rejected promise from it is outside the contract
        if (method === "draw" && mode === "reject") continue;
        it(`${method} ${mode}s after ${how}: the story reaches P0-1 and the answer, and the still lets go`, async () => {
          vi.spyOn(console, "warn").mockImplementation(() => undefined);
          vi.spyOn(console, "error").mockImplementation(() => undefined);
          const w = makeWiring({ hostile: { method, mode } });
          w.startGame();
          if (how === "full") expect(await w.until(() => w.introOver(), 70000)).toBe(true);
          else {
            await w.run(1500);
            w.intro?.skip();
          }
          expect(await w.toChoice()).toBe(true);
          await w.run(700);
          await w.answer(0);
          expect(w.text()).toBe("The answer line.");
          await w.run(1000);
          expect(w.openingStates.at(-1)).toBe("off");
          expect(w.runningClocks()).toBe(0);
          vi.restoreAllMocks();
        });
      }
    }
  }
});
