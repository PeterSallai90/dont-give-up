/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { sceneLoadData } from "../src/game/scene-art";
import { coverFit } from "../src/game/scene-fit";
import { createSceneLayer } from "../src/render/scene-layer";
import {
  cache,
  control,
  loadCalls,
  loadLog,
  makeApp,
  parsersAdded,
  resetPixi,
  spritesOf,
  unloadLog,
} from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #93: the scene layer sends the files on the list through the two-part parser and all other
// files through Pixi's loadSvg, as today. The fake Assets lands a load in one go; what happens
// between the two parts is tested in svg-parts-loader.test.ts. Here: what the game sees.

const URLS = new Map([
  ["default.svg", "/assets/default-Aa11.svg"],
  ["cabin.svg", "/assets/cabin-Bb22.svg"],
  ["wood_path.svg", "/assets/wood_path-Qq77.svg"],
  ["wood_road.svg", "/assets/wood_road-Rr88.svg"],
  ["cart_camp.svg", "/assets/cart_camp-Cc33.svg"],
  ["beat_1.svg", "/assets/beat_1-Dd44.svg"],
  ["beat_3.svg", "/assets/beat_3-Ee55.svg"],
]);
const PATH = "/assets/wood_path-Qq77.svg";
const CUT = { before: "pines_left", inside: ["mid"] };

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
const resolutionAt = (w: number, h: number, dpr: number): number =>
  Math.min(2, Math.ceil(coverFit(w, h).scale * dpr * 4) / 4);

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig() {
  const app = makeApp();
  const layer = createSceneLayer(app, URLS);
  const d = new SceneDisplay<any>({
    files: new Set(URLS.keys()),
    load: (f) => layer.load(f),
    show: (a, ms) => layer.show(a, ms),
    release: (a) => layer.release(a),
    onShown() {},
    reducedMotion: () => layer.reducedMotion(),
  });
  const shown = (): string[] =>
    spritesOf(app.stage)
      .filter((s) => s.visible)
      .map((s) => s.url);
  return { app, layer, d, shown };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  resetPixi();
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

describe("which parser loads which file (#93 AC 1, 10)", () => {
  it("wood_path goes through the svgParts parser with the cut and the usual options", async () => {
    const { layer } = rig();
    await layer.load("wood_path.svg");
    expect(loadCalls).toHaveLength(1);
    const call = loadCalls[0];
    expect(call?.src).toBe(PATH);
    expect(call?.parser).toBe("svgParts");
    expect(call?.data).toEqual({ ...sceneLoadData(resolutionAt(1000, 600, 1)), cut: CUT });
  });

  it("every other scene file and intro beat keeps the old parser and the old options", async () => {
    const { layer } = rig();
    for (const f of URLS.keys()) if (f !== "wood_path.svg") await layer.load(f);
    expect(loadCalls).toHaveLength(URLS.size - 1);
    for (const c of loadCalls) {
      expect(c.parser, c.src).toBe("loadSvg");
      expect(c.data, c.src).toEqual(sceneLoadData(resolutionAt(1000, 600, 1)));
    }
  });

  it("the resolution follows the screen and the pixel ratio, for the listed file too", async () => {
    const app = makeApp();
    app.screen.width = 360;
    app.screen.height = 640;
    app.renderer.resolution = 2;
    await createSceneLayer(app, URLS).load("wood_path.svg");
    expect(loadCalls[0]?.data.resolution).toBe(resolutionAt(360, 640, 2));
    expect(loadCalls[0]?.data.resolution).toBe(1.25);
  });

  it("the two-part parser is registered once, by name, and Pixi never picks it by itself", () => {
    rig();
    rig();
    const parsers = [...new Set(parsersAdded)];
    expect(parsers).toHaveLength(1);
    const p = parsers[0];
    expect(p.name ?? p.extension?.name).toBe("svgParts");
    for (const url of [PATH, "/assets/wood_road-Rr88.svg", "x.svg", "data:image/svg+xml,<svg/>"]) {
      expect(p.test(url), url).toBe(false);
    }
  });
});

describe("the picture appears only when it is whole (#93 AC 3, 5)", () => {
  it("while the file is loading the previous picture stays, and the new one is not on the stage", async () => {
    const r = rig();
    r.d.want("cabin", "en");
    await flush();
    r.layer.settle();
    control.hold.add("wood_path");
    r.d.want("wood_path", "en");
    await flush();
    expect(r.shown()).toEqual(["/assets/cabin-Bb22.svg"]);
    expect(spritesOf(r.app.stage).every((s) => s.alpha === 1)).toBe(true);
    control.open("wood_path");
    await flush();
    r.layer.settle();
    expect(r.shown()).toEqual([PATH]);
    expect(spritesOf(r.app.stage)[0]?.alpha).toBe(1);
  });

  it("the want of a late picture resolves only when it is shown, and the story is not asked to wait", async () => {
    const r = rig();
    control.hold.add("wood_path");
    let wanted = false;
    void r.d.want("wood_path", "en").then(() => (wanted = true));
    await flush();
    expect(wanted).toBe(false);
    expect(r.shown()).toEqual([]);
    control.open("wood_path");
    await flush();
    expect(wanted).toBe(true);
  });
});

describe("a picture that fails (#93 AC 6, 7)", () => {
  it("shows the default, warns once, and does not cache the failure", async () => {
    const r = rig();
    control.fail.add("wood_path");
    r.d.want("wood_path", "en");
    await flush();
    r.layer.settle();
    expect(r.shown()).toEqual(["/assets/default-Aa11.svg"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(Object.keys(cache).filter((k) => k.includes("wood_path"))).toEqual([]);
  });

  it("a later visit loads the picture again and shows it", async () => {
    const r = rig();
    control.fail.add("wood_path");
    r.d.want("wood_path", "en");
    await flush();
    r.d.want("cabin", "en");
    await flush();
    control.fail.clear();
    r.d.want("wood_path", "en");
    await flush();
    r.layer.settle();
    expect(loadLog.filter((u) => u === PATH)).toHaveLength(2);
    expect(r.shown()).toEqual([PATH]);
  });

  it("the default fails too: the flat colour, no picture, the story is not stopped", async () => {
    const r = rig();
    control.fail.add("wood_path");
    control.fail.add("default");
    await r.d.want("wood_path", "en");
    expect(r.shown()).toEqual([]);
    expect(r.app.renderErrors).toEqual([]);
  });
});

describe("the player leaves between the parts (#93 AC 8)", () => {
  it("a scene change: the late picture is released once, never shown, nothing stays cached", async () => {
    const r = rig();
    control.hold.add("wood_path");
    r.d.want("wood_path", "en");
    await flush();
    r.d.want("cabin", "en");
    await flush();
    control.open("wood_path");
    await flush();
    r.layer.settle();
    expect(r.shown()).toEqual(["/assets/cabin-Bb22.svg"]);
    expect(unloadLog.filter((u) => u === PATH)).toEqual([PATH]);
    expect(Object.keys(cache).filter((k) => k.includes("wood_path"))).toEqual([]);
    expect(r.app.renderErrors).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("a reset (new game, Back to menu, load of a save): the late picture is dropped and released once", async () => {
    const r = rig();
    control.hold.add("wood_path");
    r.d.want("wood_path", "en");
    await flush();
    r.d.reset();
    await flush();
    control.open("wood_path");
    await flush();
    r.layer.settle();
    expect(r.shown()).not.toContain(PATH);
    expect(unloadLog.filter((u) => u === PATH)).toEqual([PATH]);
    expect(Object.keys(cache).filter((k) => k.includes("wood_path"))).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("a language change asks for the same file again: one load, shown once, not released", async () => {
    const r = rig();
    control.hold.add("wood_path");
    r.d.want("wood_path", "en");
    await flush();
    r.d.want("wood_path", "hu");
    await flush();
    control.open("wood_path");
    await flush();
    r.layer.settle();
    expect(loadLog.filter((u) => u === PATH)).toHaveLength(1);
    expect(r.shown()).toEqual([PATH]);
    expect(unloadLog.filter((u) => u === PATH)).toEqual([]);
  });
});

describe("a resize or rotation between the parts (#93 plan 3)", () => {
  it("the resolution is read once before the load; the sprite is fitted to the new screen", async () => {
    const r = rig();
    control.hold.add("wood_path");
    r.d.want("wood_path", "en");
    await flush();
    r.app.resize(500, 900);
    control.open("wood_path");
    await flush();
    r.layer.settle();
    expect(loadCalls).toHaveLength(1);
    expect(loadCalls[0]?.data.resolution).toBe(resolutionAt(1000, 600, 1));
    const sprite = spritesOf(r.app.stage)[0];
    const fit = coverFit(500, 900);
    // The fake texture is 2000 wide; the sprite is scaled to the board.
    expect(sprite?.scale).toBeCloseTo((fit.scale * 1600) / 2000, 6);
    expect(sprite?.x).toBeCloseTo(fit.x, 6);
  });
});
