/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { boardView } from "../src/game/intro-motion";
import type { IntroFrame } from "../src/game/intro-player";
import { createIntroStage } from "../src/render/intro-stage";
import { Container } from "./helpers/fake-pixi";

vi.mock("pixi.js", async () => await import("./helpers/fake-pixi"));

// Issue #19 review round 1, blocker B2: from the second new game the intro had no pictures. One
// stage per intro, end() final for that stage, the layer view cleared only by a stage that set it.

function make() {
  const listeners = new Set<() => void>();
  const app: any = {
    stage: new Container(),
    screen: { width: 1000, height: 600 },
    renderer: {
      texture: {},
      on: (_e: string, f: () => void) => listeners.add(f),
      off: (_e: string, f: () => void) => listeners.delete(f),
    },
    ticker: { started: false },
    render: vi.fn(),
  };
  const views: any[] = [];
  const layer: any = {
    load: vi.fn(() => Promise.resolve({ width: 2000, source: {} })),
    release: vi.fn(),
    settle: vi.fn(),
    setView: (v: unknown) => views.push(v),
    under: vi.fn(() => false),
  };
  return { app, layer, views, listeners };
}

const frame = (white = 0, beat: 1 | 2 | 3 | 4 | 5 = 1): IntroFrame =>
  ({
    beat,
    stills: [{ beat, alpha: 1 }],
    white,
    motion: { from: { beat, t: 1000 }, to: { beat, t: 1000 }, mix: 0 },
  }) as unknown as IntroFrame;
const tex = { width: 2000, source: {} } as any;
const still = () => tex;

describe("the intro stage (#19)", () => {
  it("draw: the layer and the still container get the same view in the same call", () => {
    const { app, layer, views } = make();
    const stage = createIntroStage(app, layer);
    stage.draw(frame(), still);
    const want = boardView(1000, 600, frame().motion);
    expect(views.at(-1)).toEqual(want);
    const stills = app.stage.children[0];
    expect([stills.position.x, stills.position.y, stills.scale.x]).toEqual([
      want.x,
      want.y,
      want.scale,
    ]);
    expect(stills.children).toHaveLength(1);
    expect(stills.children[0].visible).toBe(true);
  });

  it("draw: the white sprite follows frame.white and covers the screen", () => {
    const { app, layer } = make();
    const stage = createIntroStage(app, layer);
    stage.draw(frame(0.4), still);
    const white = app.stage.children[1];
    expect([white.visible, white.alpha, white.width, white.height]).toEqual([true, 0.4, 1000, 600]);
    stage.draw(frame(0), still);
    expect(white.visible).toBe(false);
  });

  it("a resize redraws the current frame with the new screen size", () => {
    const { app, layer, views, listeners } = make();
    const stage = createIntroStage(app, layer);
    stage.draw(frame(), still);
    app.screen.width = 500;
    app.screen.height = 900;
    for (const f of [...listeners]) f();
    expect(views.at(-1)).toEqual(boardView(500, 900, frame().motion));
  });

  it("end: nothing is left (containers, resize listener, layer view)", () => {
    const { app, layer, views, listeners } = make();
    const stage = createIntroStage(app, layer);
    stage.draw(frame(0.5), still);
    const [stills, white] = app.stage.children;
    const sprite = stills.children[0];
    expect(listeners.size).toBe(1);
    stage.end();
    expect(app.stage.children).toEqual([]);
    expect(listeners.size).toBe(0);
    expect(views.at(-1)).toBeUndefined();
    expect(views.length).toBeGreaterThan(1);
    expect([stills.destroyed, white.destroyed, sprite.destroyed]).toEqual([true, true, true]);
  });

  it("end: is final; a draw after it, and a second end(), do nothing", () => {
    const { app, layer, views } = make();
    const stage = createIntroStage(app, layer);
    stage.draw(frame(), still);
    stage.end();
    const n = views.length;
    stage.draw(frame(), still);
    stage.end();
    expect(views).toHaveLength(n);
    expect(app.stage.children).toEqual([]);
  });

  it("draw, end, then a second stage draws again (the second new game has pictures)", () => {
    const { app, layer, views, listeners } = make();
    const first = createIntroStage(app, layer);
    first.draw(frame(), still);
    first.end();
    const second = createIntroStage(app, layer);
    second.draw(frame(0.3, 2), still);
    expect(app.stage.children).toHaveLength(2);
    const [stills, white] = app.stage.children;
    expect(stills.destroyed).toBe(false);
    expect(stills.children).toHaveLength(1);
    expect(stills.children[0].visible).toBe(true);
    expect(white.visible).toBe(true);
    expect(views.at(-1)).toEqual(boardView(1000, 600, frame(0, 2).motion));
    expect(listeners.size).toBe(1);
  });

  it("a late end() of an old stage leaves the view and containers of a newer one", () => {
    const { app, layer, views } = make();
    const old = createIntroStage(app, layer);
    const ended = createIntroStage(app, layer);
    ended.draw(frame(), still);
    ended.end();
    old.end(); // never drew: owns no view
    const fresh = createIntroStage(app, layer);
    fresh.draw(frame(), still);
    ended.end(); // already over: nothing
    expect(views.at(-1)).toEqual(boardView(1000, 600, frame().motion));
    expect(app.stage.children.some((c: any) => !c.destroyed && c.children?.length === 1)).toBe(
      true,
    );
  });

  it("release forwards to the layer and drops the still's sprite", () => {
    const { app, layer } = make();
    const stage = createIntroStage(app, layer);
    stage.draw(frame(), still);
    const stills = app.stage.children[0];
    stage.release(tex);
    expect(layer.release).toHaveBeenCalledWith(tex);
    expect(stills.children).toHaveLength(0);
  });
});

describe("wiring in src/main.ts", () => {
  it("a new stage is made for every intro, inside the intro() call, never once for the app", () => {
    // main.ts only hands over a factory; src/game/pixi-view.ts calls it inside intro().
    const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
    expect(main.match(/createIntroStage\(/g) ?? []).toHaveLength(1);
    expect(main).toMatch(/createIntroStage: \(\) => createIntroStage\(app, layer\)/);
    const src = readFileSync(new URL("../src/game/pixi-view.ts", import.meta.url), "utf8");
    const calls = src.match(/deps\.createIntroStage\(/g) ?? [];
    expect(calls).toHaveLength(1);
    const introAt = src.indexOf("intro: (lang, band) =>");
    expect(introAt).toBeGreaterThan(0);
    expect(src.indexOf("deps.createIntroStage(")).toBeGreaterThan(introAt);
    expect(src.slice(introAt, src.indexOf("deps.createIntroStage("))).not.toMatch(/\n {6}\}/);
  });
});
