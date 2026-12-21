/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWiring, settle } from "./helpers/main-rig";
import { loadLog, resetPixi, spritesOf, unloadLog } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #108 AC 1, 2 and 3: the hand-over from picture 5 to the standing trio. The real SceneDisplay,
// scene layer, intro stage, figure layer, FigureDisplay, story view, introFlow, startIntro and
// OpeningStill, wired as in src/main.ts (hold while picture 5 is open or shown, release when it is
// gone), on the strict Pixi fake. The frame check counts every render: picture 5 and any figure
// must never both have an alpha above 0. The hold must be released on every way out of picture 5,
// or the figures would stay away for the whole game: each way out ends with a probe (a new want
// that has to show).

vi.setConfig({ testTimeout: 90000 });

beforeEach(() => {
  resetPixi();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

type Wiring = ReturnType<typeof makeWiring>;
const is5 = (u: string): boolean => /beat_5\.svg/.test(u);
const live5 = (w: Wiring) => w.sprites().filter((s) => is5(s.url) && !s.destroyed && s.visible);
const figs = (w: Wiring) => (w.figures as NonNullable<Wiring["figures"]>).sprites();
const maxFig = (w: Wiring): number => Math.max(0, ...figs(w).map((s) => s.alpha));
const probe = (w: Wiring): Promise<number> =>
  (w.figures as NonNullable<Wiring["figures"]>).probe((ms) => w.run(ms, 16));

/** Plays to P0-1 with picture 5 up. */
async function reach(w: Wiring, how: "full" | "white" = "white"): Promise<void> {
  w.startGame();
  if (how === "full") expect(await w.until(() => w.introOver(), 70000)).toBe(true);
  else {
    const inWhite = (): boolean => {
      const s = w.lastIntro();
      return s?.phase === "transition" && s.beat === 3;
    };
    expect(await w.until(inWhite, 70000)).toBe(true);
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
  await w.run(400);
}

/** Steps of 16 ms; when picture 5 is gone, when a figure first shows, when all are at alpha 1. */
async function watch(w: Wiring, ms: number) {
  const out = { gone5: -1, firstFigure: -1, full: -1, partial: 0, five: [] as number[] };
  for (let t = 0; t <= ms; t += 16) {
    await w.step(16);
    const five = live5(w).length > 0;
    const a = maxFig(w);
    if (!five && out.gone5 < 0) out.gone5 = t;
    if (five && a > 0) out.five.push(t);
    if (a > 0 && out.firstFigure < 0) out.firstFigure = t;
    if (a > 0 && a < 1) out.partial++;
    if (figs(w).length === 3 && figs(w).every((s) => s.alpha === 1) && out.full < 0) out.full = t;
  }
  return out;
}

describe("AC 1: the first line at once, picture 5 leaves, then the trio fades in", () => {
  it.each([
    ["Stay", 0],
    ["Explore", 1],
  ])("%s: no frame has picture 5 and a figure together; the fade is 0.3 s", async (_n, pick) => {
    const w = makeWiring({ figures: "now" });
    await reach(w);
    expect(live5(w)[0]?.alpha).toBe(1);
    expect(figs(w)).toEqual([]);
    await w.answer(pick);
    expect(w.text()).toBe("The answer line.");
    const t = await watch(w, 1500);
    expect(t.gone5).toBeGreaterThanOrEqual(0);
    expect(t.gone5).toBeLessThanOrEqual(500 + 32);
    expect(t.five).toEqual([]);
    expect(t.firstFigure).toBeGreaterThanOrEqual(t.gone5);
    expect(t.partial).toBeGreaterThan(0);
    expect(t.full - t.firstFigure).toBeLessThanOrEqual(300 + 32);
    expect(w.figures?.overlaps).toEqual([]);
    expect(
      figs(w)
        .map((s) => s.url)
        .sort(),
    ).toEqual(["fig/dani", "fig/lili", "fig/mira"]);
    expect(live5(w)).toEqual([]);
    expect(w.text()).toBe("The answer line.");
    expect(w.app.renderErrors).toEqual([]);
  });

  it("picture 5 is loaded and released once, and never comes back", async () => {
    const w = makeWiring({ figures: "now" });
    await reach(w);
    await w.answer(0);
    await w.run(1500, 16);
    await w.storyView.continue();
    await w.run(500, 16);
    expect(loadLog.filter(is5)).toHaveLength(1);
    expect(unloadLog.filter(is5)).toHaveLength(1);
    expect(live5(w)).toEqual([]);
  });

  it("after a full intro (no skip) the hand-over is the same", async () => {
    const w = makeWiring({ figures: "now" });
    await reach(w, "full");
    await w.answer(1);
    const t = await watch(w, 1500);
    expect(t.five).toEqual([]);
    expect(w.figures?.overlaps).toEqual([]);
    expect(figs(w)).toHaveLength(3);
  });

  it("with reduced motion picture 5 is cut and the trio is cut in after it", async () => {
    const w = makeWiring({ figures: "now", motion: false });
    await reachReduced(w);
    expect(live5(w)[0]?.alpha).toBe(1);
    await w.answer(0);
    expect(w.text()).toBe("The answer line.");
    const t = await watch(w, 600);
    expect(t.gone5).toBeLessThanOrEqual(32);
    expect(t.partial).toBe(0);
    expect(t.five).toEqual([]);
    expect(figs(w).every((s) => s.alpha === 1)).toBe(true);
    expect(figs(w)).toHaveLength(3);
    expect(w.figures?.overlaps).toEqual([]);
  });
});

describe("AC 2: a late or failing trio never holds anything back", () => {
  it("a late trio joins with the fade while the line is on, picture 5 never waits", async () => {
    const w = makeWiring({ figures: "late" });
    await reach(w);
    await w.answer(0);
    const t = await watch(w, 800);
    expect(t.gone5).toBeLessThanOrEqual(500 + 32);
    expect(figs(w)).toEqual([]);
    expect(w.storyView.state.screen.kind).toBe("line");
    w.figures?.arrive();
    const after = await watch(w, 800);
    expect(after.partial).toBeGreaterThan(0);
    expect(after.full - after.firstFigure).toBeLessThanOrEqual(300 + 32);
    expect(figs(w)).toHaveLength(3);
    expect(live5(w)).toEqual([]);
    expect(w.figures?.overlaps).toEqual([]);
    expect(w.storyView.state.screen).toMatchObject({ kind: "line" });
  });

  it("a trio that fails leaves the backdrop alone, with no error", async () => {
    const w = makeWiring({ figures: "fail" });
    await reach(w);
    await w.answer(1);
    const t = await watch(w, 1500);
    expect(t.gone5).toBeLessThanOrEqual(500 + 32);
    expect(figs(w)).toEqual([]);
    expect(w.text()).toBe("The answer line.");
    expect(w.app.renderErrors).toEqual([]);
    w.storyView.continue();
    await w.run(300, 16);
    expect(w.storyView.state.screen.kind).not.toBe("blank");
  });

  it("a failed trio, then files that work: the figures show (hold released)", async () => {
    const w = makeWiring({ figures: "fail" });
    await reach(w);
    await w.answer(0);
    await w.run(1500, 16);
    w.figures?.setMode("now");
    expect(await probe(w)).toBe(3);
  });
});

describe("AC 6: a reload at P0-1 shows picture 5 only, the answer hands over as in AC 1", () => {
  it("restored: picture 5, no figure, then the same hand-over", async () => {
    const w = makeWiring({ figures: "now" });
    w.startRestored();
    await w.run(1500, 16);
    expect(live5(w)[0]?.alpha).toBe(1);
    expect(figs(w)).toEqual([]);
    expect(w.storyView.state).not.toHaveProperty("figures");
    await w.answer(0);
    const t = await watch(w, 1500);
    expect(t.five).toEqual([]);
    expect(t.gone5).toBeLessThanOrEqual(500 + 32);
    expect(figs(w)).toHaveLength(3);
    expect(w.figures?.overlaps).toEqual([]);
  });
});

describe("the hold is released on every way out of picture 5", () => {
  it("the normal answer", async () => {
    const w = makeWiring({ figures: "now" });
    await reach(w);
    await w.answer(0);
    await w.run(1500, 16);
    expect(await probe(w)).toBe(3);
  });

  it("a new game while picture 5 is up", async () => {
    const w = makeWiring({ figures: "now" });
    await reach(w);
    expect(figs(w)).toEqual([]);
    w.dropGame();
    await w.run(300, 16);
    w.app.stage.visible = true;
    expect(await probe(w)).toBe(3);
    expect(w.figures?.sprites().filter((s) => s.url.startsWith("fig/"))).toHaveLength(3);
  });

  it("the new game after a dropped one hands over cleanly (a language switch)", async () => {
    const w = makeWiring({ figures: "now" });
    await reach(w);
    w.startGame();
    expect(await w.toBeat(5)).toBe(true);
    w.intro?.skip();
    expect(await w.toChoice()).toBe(true);
    await w.run(700);
    expect(live5(w)[0]?.alpha).toBe(1);
    expect(figs(w)).toEqual([]);
    await w.answer(0);
    const t = await watch(w, 1500);
    expect(t.five).toEqual([]);
    expect(figs(w)).toHaveLength(3);
    expect(w.figures?.overlaps).toEqual([]);
  });

  it("a new game after the answer leaves no figure behind", async () => {
    const w = makeWiring({ figures: "now" });
    await reach(w);
    await w.answer(0);
    await w.run(1500, 16);
    expect(figs(w)).toHaveLength(3);
    w.dropGame();
    await w.run(300, 16);
    expect(figs(w)).toEqual([]);
    expect(w.sprites().filter((s) => s.url.startsWith("fig/") && !s.destroyed)).toEqual([]);
  });

  it("reduced motion", async () => {
    const w = makeWiring({ figures: "now", motion: false });
    await reachReduced(w);
    await w.answer(1);
    await w.run(400, 16);
    expect(await probe(w)).toBe(3);
  });

  it("the picture of the still fails to load: the answer releases the hold at once", async () => {
    const w = makeWiring({ figures: "now", hostile: { method: "loadStill", mode: "reject" } });
    w.startGame();
    expect(await w.until(() => w.introOver(), 70000)).toBe(true);
    expect(await w.toChoice()).toBe(true);
    await w.run(700);
    await w.answer(0);
    const t = await watch(w, 1200);
    expect(t.five).toEqual([]);
    expect(figs(w)).toHaveLength(3);
    expect(w.figures?.overlaps).toEqual([]);
  });

  it.each([
    ["end", "throw"],
    ["end", "reject"],
    ["releaseStill", "throw"],
    ["releaseStill", "reject"],
  ] as const)("a picture call that fails on the way out: %s %s", async (method, mode) => {
    const w = makeWiring({ figures: "now", hostile: { method, mode } });
    await reach(w);
    await w.answer(0);
    await w.run(1500, 16);
    expect(await probe(w)).toBe(3);
    expect(w.figures?.overlaps).toEqual([]);
  });
});

describe("frames: nothing is ever drawn twice", () => {
  it("each figure is one sprite", async () => {
    const w = makeWiring({ figures: "now" });
    await reach(w);
    await w.answer(0);
    for (let i = 0; i < 100; i++) {
      await w.step(16);
      const urls = figs(w).map((s) => s.url);
      expect(new Set(urls).size).toBe(urls.length);
    }
    expect(spritesOf(w.app.stage).filter((s) => s.url.startsWith("fig/") && s.destroyed)).toEqual(
      [],
    );
  });
});
