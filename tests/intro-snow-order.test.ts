/* eslint-disable @typescript-eslint/no-explicit-any,
   @typescript-eslint/explicit-function-return-type */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createIntroStage } from "../src/render/intro-stage";
import { loadValues, type Flake } from "./helpers/snow-api";
import { Container } from "./helpers/fake-pixi";
import { begin, rig } from "./helpers/snow-session-rig";

vi.mock("pixi.js", async () => await import("./helpers/fake-pixi"));
afterEach(() => vi.restoreAllMocks());

// Issue #100 AC 6.1 and AC 6.5, as the BA decided them after the technical plan:
// - 6.1: backdrop, snow, beat picture, beat-2 white; during the 0.8 s dissolve picture 4 counts as
//   painted into the backdrop, so snow may show over it (snow never goes into the guest layer).
// - 6.5: after the intro ends the snow fades out over at most SNOW_OUT_MS (500 ms), then nothing is
//   left (no flake, sprite, texture or clock callback); Skip removes it at once; picture 5 is not
//   faded by this (D44).
// ASSUMPTION (plan 1D): IntroStageLike.snow() creates the layer once per stage and puts its
// container between the scene layer and the stills.
function make() {
  const listeners = new Set<() => void>();
  const app: any = {
    stage: new Container(),
    screen: { width: 1000, height: 600 },
    renderer: {
      texture: {},
      on: (_e: string, f: () => void) => listeners.add(f),
      off: (_e: string, f: () => void) => listeners.delete(f),
      generateTexture: () => ({ destroy() {} }),
    },
    ticker: { started: false },
    render: vi.fn(),
  };
  const guests: unknown[] = [];
  const layer: any = {
    load: vi.fn(() => Promise.resolve({ width: 2000, source: {} })),
    release: vi.fn(),
    settle: vi.fn(),
    setView: vi.fn(),
    under: vi.fn((c: unknown) => {
      guests.push(c);
      return true;
    }),
  };
  return { app, layer, guests };
}
const frame = (beat: 1 | 2 | 3 | 4 | 5, from = beat, mix = 0, white = 0): any => ({
  beat,
  stills: [{ beat, alpha: 1 }],
  white,
  motion: { from: { beat: from, t: 1000 }, to: { beat, t: 1000 }, mix },
});
const tex = { width: 2000, source: {} } as any;
const flakes: Flake[] = [{ x: 10, y: 10, size: 2, alpha: 0.5 }];

describe("AC 6.1: the draw order", () => {
  it("the snow container sits between the backdrop and the stills, and the white is on top", () => {
    const { app, layer } = make();
    const stage: any = createIntroStage(app, layer);
    const snow = stage.snow();
    stage.draw(frame(2), () => tex);
    const kids = app.stage.children as any[];
    const iSnow = kids.indexOf(snow.container);
    // the stage adds the stills and the white (in that order) and puts the snow under both
    const iStills = kids.length - 2;
    const iWhite = kids.length - 1;
    expect(iSnow).toBeGreaterThanOrEqual(0);
    expect(iSnow).toBeLessThan(iStills);
    expect(iStills).toBeLessThan(iWhite);
    expect(kids.at(-1)).not.toBe(snow.container);
  });

  it("asking twice gives the same layer (one per stage)", () => {
    const { app, layer } = make();
    const stage: any = createIntroStage(app, layer);
    expect(stage.snow()).toBe(stage.snow());
    expect(app.stage.children.filter((k: any) => k === stage.snow().container)).toHaveLength(1);
  });

  it("during the 4 to 5 dissolve the snow stays on the stage, above the guest layer of still 4", () => {
    const { app, layer, guests } = make();
    const stage: any = createIntroStage(app, layer);
    const snow = stage.snow();
    const still = (b: number): any => (b === 4 || b === 5 ? tex : undefined);
    const f4 = (alpha: number, mix: number): any => ({
      beat: 5,
      stills: [
        { beat: 4, alpha: 1 - mix },
        { beat: 5, alpha },
      ],
      white: 0,
      motion: { from: { beat: 4, t: 1000 }, to: { beat: 5, t: 1000 }, mix },
    });
    for (const [alpha, mix] of [
      [0, 0],
      [0.3, 0.3],
      [0.7, 0.7],
    ] as const) {
      stage.draw(f4(alpha, mix), still);
    }
    expect(guests.length).toBeGreaterThan(0);
    for (const g of guests) {
      expect(g).not.toBe(snow.container);
      expect((g as any).children).not.toContain(snow.container);
    }
    expect(snow.container.parent).toBe(app.stage);
  });

  it("the snow is under the beat-2 white: the white is the last child while it shows", () => {
    const { app, layer } = make();
    const stage: any = createIntroStage(app, layer);
    const snow = stage.snow();
    stage.draw(frame(2, 1, 0.5, 0.8), () => tex);
    const kids = app.stage.children as any[];
    expect(kids.indexOf(snow.container)).toBeLessThan(kids.length - 1);
  });

  it("a frame that changes only the snow still renders", () => {
    const { app, layer } = make();
    const stage: any = createIntroStage(app, layer);
    const snow = stage.snow();
    stage.draw(frame(1), () => tex);
    app.render.mockClear();
    snow.set(flakes, 1);
    stage.draw(frame(1), () => tex);
    expect(app.render).toHaveBeenCalled();
  });

  it("the stage's end() ends the snow with it: the container is gone from the stage", () => {
    const { app, layer } = make();
    const stage: any = createIntroStage(app, layer);
    const snow = stage.snow();
    snow.set(flakes, 1);
    stage.end();
    expect(app.stage.children).not.toContain(snow.container);
    expect(snow.container.destroyed).toBe(true);
  });
});

describe("AC 6.1 and 3: the snow layer after it ended (Off, then On in the same intro)", () => {
  it("snow() after the layer ended gives a live layer between the scene layer and the stills", () => {
    const { app, layer } = make();
    const stage: any = createIntroStage(app, layer);
    const first = stage.snow();
    first.set(flakes, 1);
    first.end();
    const second = stage.snow();
    expect(second).not.toBe(first);
    expect(second.container.destroyed).toBe(false);
    stage.draw(frame(2), () => tex);
    const kids = app.stage.children as any[];
    expect(kids).not.toContain(first.container);
    expect(kids.filter((k) => k === second.container)).toHaveLength(1);
    expect(kids.indexOf(second.container)).toBeGreaterThanOrEqual(0);
    expect(kids.indexOf(second.container)).toBeLessThan(kids.length - 2);
    expect(stage.snow()).toBe(second);
  });
});

describe("AC 6.5: the end of the snow", () => {
  it("Skip removes the snow at once: views ended, no flake, no clock callback", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(6000);
    expect(r.live().length).toBeGreaterThan(0);
    s.skip();
    await s.done;
    for (const v of r.views) expect(v.ends).toBe(1);
    expect(r.live()).toHaveLength(0);
    await r.run(100);
    expect(r.running()).toBe(false);
    const sets = r.totalSets();
    await r.run(1000);
    expect(r.totalSets()).toBe(sets);
  });

  it("a played intro hands over, then the snow fades within SNOW_OUT_MS and nothing is left", async () => {
    const v = await loadValues();
    const r = rig();
    const s = await begin(r);
    await r.until((f) => f.beat === 5 && f.motion.from.beat === 5);
    await r.until(() => r.handovers.length === 1, 60_000);
    await s.done;
    const alphaAtEnd = r.views.at(-1)?.alpha ?? 1;
    // the fade runs on the intro's clock after the hand-over
    let t = 0;
    let lastAlpha = alphaAtEnd;
    while (t < v.SNOW_OUT_MS) {
      await r.step();
      t += 16;
      const alpha = r.views.at(-1)?.alpha ?? 0;
      expect(alpha).toBeLessThanOrEqual(lastAlpha + 1e-9);
      lastAlpha = alpha;
    }
    await r.run(64);
    for (const view of r.views) expect(view.ends).toBe(1);
    expect(r.live()).toHaveLength(0);
    expect(r.running()).toBe(false);
  });

  it("the fade takes no more than 0.5 s and not no time at all while the snow is on", async () => {
    const v = await loadValues();
    expect(v.SNOW_OUT_MS).toBeLessThanOrEqual(500);
    const r = rig();
    await begin(r);
    await r.until((f) => f.beat === 5 && f.motion.from.beat === 5);
    await r.until(() => r.handovers.length === 1, 60_000);
    await r.step();
    // right after the hand-over the snow is still there (it fades, it does not cut)
    expect(r.views.every((x) => x.ends === 0) || r.views.every((x) => x.alpha < 1)).toBe(true);
  });

  it("after the hand-over the intro's clock is not left running (the player reads the first choice)", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(40_000 + 20_000);
    await s.done;
    await r.run(600);
    expect(r.running()).toBe(false);
    const sets = r.totalSets();
    await r.run(500);
    expect(r.totalSets()).toBe(sets);
  });

  it("destroy during the fade ends the views at once, exactly once", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(6000);
    s.destroy();
    for (const view of r.views) expect(view.ends).toBe(1);
    await r.run(600);
    for (const view of r.views) expect(view.ends).toBe(1);
  });
});
