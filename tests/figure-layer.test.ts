/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { coverFit } from "../src/game/scene-fit";
import { SCENE_URLS } from "../src/render/scene-files";
import { createSceneLayer } from "../src/render/scene-layer";
import {
  layerApi,
  placementApi,
  type DrawnFigure,
  type FigureSpec,
  type Look,
} from "./helpers/figure-api";
import { SCREENS } from "./helpers/figure-geometry";
import { loadLog, makeApp, makeTexture, resetPixi, spritesOf } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #107 AC 2, 3, 6 and 8 on the Pixi side (src/render/figure-layer.ts) with the strict Pixi fakes of
// #19: the layer order, the place and the size of each figure on each screen, the refit on a
// resize, and no render with a destroyed texture. The layer is created with the application
// (createFigureLayer(app)); draw() shows exactly the figures it is given, release() ends an art.
// A figure texture is the figure box cut out of its sheet, so its width in the texture is the
// width of the box on the board times a raster resolution: the test uses 2.

beforeEach(() => resetPixi());

const look: Look = "worn";
async function rig(w = 1000, h = 600) {
  const { PLACEMENTS, FIGURE_BOXES } = await placementApi();
  const { createFigureLayer } = await layerApi();
  const app = makeApp();
  app.screen.width = w;
  app.screen.height = h;
  const scene = createSceneLayer(app, new Map(SCENE_URLS));
  const layer = createFigureLayer(app);
  const tex = (name: string, file: "mira" | "lili" | "dani") => {
    const box = FIGURE_BOXES[file] as { w: number; h: number };
    return makeTexture("fig/" + name, box.w * 2, box.h * 2);
  };
  const drawn = (
    scene_: string,
    file: "mira" | "lili" | "dani",
    alpha = 1,
    art = tex(scene_ + file, file),
  ): DrawnFigure<any> => ({
    art,
    alpha,
    spec: {
      entry: file,
      file,
      look,
      place: PLACEMENTS[scene_]?.[file],
    } as FigureSpec,
  });
  return { app, scene, layer, drawn, PLACEMENTS, FIGURE_BOXES };
}

const figSprites = (app: any) => spritesOf(app.stage).filter((s) => s.url.startsWith("fig/"));

describe("AC 2: the layer is in front of the backdrop", () => {
  it("is the second child of the stage, right after the scene container", async () => {
    const { app, scene, layer, drawn } = await rig();
    const cabin = await scene.load("cabin.svg");
    scene.show(cabin, 0);
    layer.draw([drawn("cabin", "mira")]);
    // #76: the world light is the third child, over the scene and the figures.
    expect(app.stage.children).toHaveLength(3);
    const [first, second] = app.stage.children;
    expect(first.children.map((c: any) => c.texture.url)).toEqual([
      expect.stringMatching(/cabin/u),
    ]);
    expect(second.children.map((c: any) => c.texture.url)).toEqual(["fig/cabinmira"]);
  });

  it("figure sprites are painted after the backdrop sprite", async () => {
    const { app, scene, layer, drawn } = await rig();
    const cabin = await scene.load("cabin.svg");
    scene.show(cabin, 0);
    layer.draw([drawn("cabin", "mira"), drawn("cabin", "lili")]);
    const urls = spritesOf(app.stage).map((s) => s.url);
    expect(urls[0]).toMatch(/cabin/u);
    expect(urls.slice(1)).toEqual(["fig/cabinmira", "fig/cabinlili"]);
    // the figure container index does not move when a backdrop comes or goes
    scene.show(null, 0);
    expect(figSprites(app)).toHaveLength(2);
    expect(app.stage.children[1].children).toHaveLength(2);
  });

  it("draw() paints in the order of the list and sets the alpha of each figure", async () => {
    const { app, layer, drawn } = await rig();
    layer.draw([
      drawn("cabin", "dani", 0.25),
      drawn("cabin", "mira", 1),
      drawn("cabin", "lili", 0.5),
    ]);
    expect(figSprites(app).map((s) => [s.url, s.alpha])).toEqual([
      ["fig/cabindani", 0.25],
      ["fig/cabinmira", 1],
      ["fig/cabinlili", 0.5],
    ]);
  });

  it("loads nothing and decodes nothing: the textures come from the caller", async () => {
    const { layer, drawn } = await rig();
    layer.draw([drawn("cabin", "mira")]);
    expect(loadLog).toEqual([]);
  });
});

describe("AC 3: a figure that stays keeps its sprite", () => {
  it("draw() with the same art again changes the alpha of the same sprite", async () => {
    const { app, layer, drawn } = await rig();
    const mira = drawn("cabin", "mira", 1);
    const lili = drawn("cabin", "lili", 0);
    layer.draw([mira, lili]);
    const before = app.stage.children[1].children.slice();
    layer.draw([mira, { ...lili, alpha: 0.6 }]);
    expect(app.stage.children[1].children).toEqual(before);
    expect(app.stage.children[1].children[0]).toBe(before[0]);
    expect(figSprites(app).map((s) => s.alpha)).toEqual([1, 0.6]);
  });

  it("an art that is no longer in the list loses its sprite but keeps its texture", async () => {
    const { app, layer, drawn } = await rig();
    const mira = drawn("cabin", "mira");
    const lili = drawn("cabin", "lili");
    layer.draw([mira, lili]);
    layer.draw([mira]);
    expect(figSprites(app).map((s) => s.url)).toEqual(["fig/cabinmira"]);
    expect(lili.art.destroyed).toBe(false);
    layer.draw([mira, lili]);
    expect(figSprites(app)).toHaveLength(2);
  });
});

describe("AC 8: place and size on every screen", () => {
  for (const s of SCREENS) {
    it(`${s.name}: each sprite stands where its placement says on the board`, async () => {
      const { app, layer, drawn, PLACEMENTS, FIGURE_BOXES } = await rig(s.w, s.h);
      const fit = coverFit(s.w, s.h);
      const list: DrawnFigure<any>[] = [];
      for (const [scene, rows] of Object.entries(PLACEMENTS)) {
        for (const file of ["mira", "lili", "dani"] as const) {
          if (rows[file]) list.push(drawn(scene, file));
        }
      }
      expect(list.length).toBeGreaterThanOrEqual(14);
      for (const d of list) {
        layer.draw([d]);
        const [sp] = figSprites(app);
        const p = d.spec.place;
        const box = FIGURE_BOXES[d.spec.file] as { x: number; y: number; w: number; h: number };
        const left = p.x + (box.x - 800) * p.scale;
        const top = p.y + (box.y - 800) * p.scale;
        const k = fit.scale * p.scale;
        const label = `${d.art.url} on ${s.name}`;
        expect(sp?.x, label).toBeCloseTo(fit.x + fit.scale * left, 3);
        expect(sp?.y, label).toBeCloseTo(fit.y + fit.scale * top, 3);
        expect((sp?.scale ?? 0) * d.art.width, label).toBeCloseTo(box.w * k, 3);
        expect((sp?.scale ?? 0) * d.art.height, label).toBeCloseTo(box.h * k, 3);
      }
    });

    it(`${s.name}: the head of every figure is on screen`, async () => {
      const { app, layer, drawn, PLACEMENTS } = await rig(s.w, s.h);
      for (const [scene, rows] of Object.entries(PLACEMENTS)) {
        for (const file of ["mira", "lili", "dani"] as const) {
          if (!rows[file]) continue;
          layer.draw([drawn(scene, file)]);
          const [sp] = figSprites(app);
          expect(sp?.y ?? -1, scene + file).toBeGreaterThanOrEqual(0);
          expect(sp?.x ?? -1, scene + file).toBeGreaterThanOrEqual(0);
        }
      }
    });
  }

  it("a resize refits every figure without a new draw, and renders", async () => {
    const { app, layer, drawn } = await rig(360, 640);
    const d = drawn("cabin", "mira");
    layer.draw([d]);
    app.resize(1280, 720);
    const fit = coverFit(1280, 720);
    const [sp] = figSprites(app);
    const p = d.spec.place;
    expect((sp?.scale ?? 0) * d.art.width).toBeCloseTo(236 * p.scale * fit.scale, 3);
    expect(sp?.x).toBeCloseTo(fit.x + fit.scale * (p.x + (675 - 800) * p.scale), 3);
    expect(() => app.render()).not.toThrow();
  });
});

describe("#104: a mirrored figure (placement flip)", () => {
  const flipped = { x: 824, y: 774, scale: 0.85, flip: true };
  /** The mirrored box on the board: left edge x + (800 - box.x - box.w) x scale. */
  const mirrored = (b: { x: number; y: number; w: number; h: number }, p = flipped) => ({
    left: p.x + (800 - b.x - b.w) * p.scale,
    top: p.y + (b.y - 800) * p.scale,
  });

  for (const s of SCREENS) {
    it(`${s.name}: mirrored, from the right edge, same size`, async () => {
      const { app, layer, drawn, FIGURE_BOXES } = await rig(s.w, s.h);
      const d = drawn("cabin", "mira");
      d.spec = { ...d.spec, place: flipped };
      layer.draw([d]);
      const [sp] = figSprites(app);
      const box = FIGURE_BOXES.mira as { x: number; y: number; w: number; h: number };
      const fit = coverFit(s.w, s.h);
      const k = fit.scale * flipped.scale;
      const m = mirrored(box);
      expect(sp?.scale ?? 0).toBeLessThan(0);
      expect(Math.abs(sp?.scale ?? 0) * d.art.width).toBeCloseTo(box.w * k, 3);
      expect(sp?.x).toBeCloseTo(fit.x + fit.scale * (m.left + box.w * flipped.scale), 3);
      expect(sp?.y).toBeCloseTo(fit.y + fit.scale * m.top, 3);
    });
  }

  it("is still mirrored and on the same board place after a resize, and renders", async () => {
    const { app, layer, drawn, FIGURE_BOXES } = await rig(360, 640);
    const d = drawn("cabin", "mira");
    d.spec = { ...d.spec, place: flipped };
    layer.draw([d]);
    app.resize(1280, 720);
    const [sp] = figSprites(app);
    const box = FIGURE_BOXES.mira as { x: number; y: number; w: number; h: number };
    const fit = coverFit(1280, 720);
    const m = mirrored(box);
    expect(sp?.scale ?? 0).toBeLessThan(0);
    expect(Math.abs(sp?.scale ?? 0) * d.art.width).toBeCloseTo(
      box.w * flipped.scale * fit.scale,
      3,
    );
    expect(sp?.x).toBeCloseTo(fit.x + fit.scale * (m.left + box.w * flipped.scale), 3);
    expect(() => app.render()).not.toThrow();
  });

  it("a figure without flip is not mirrored (control)", async () => {
    const { app, layer, drawn } = await rig();
    layer.draw([drawn("cabin", "mira")]);
    expect(figSprites(app)[0]?.scale ?? 0).toBeGreaterThan(0);
  });
});

describe("AC 6: a texture is destroyed after its sprite and never rendered destroyed", () => {
  it("release() takes the sprite away first and then destroys the texture", async () => {
    const { app, layer, drawn } = await rig();
    const d = drawn("cabin", "mira");
    layer.draw([d]);
    const sprite = app.stage.children[1].children[0];
    const order: string[] = [];
    d.art.destroy = () => {
      order.push(sprite.destroyed ? "sprite first" : "texture first");
      d.art.destroyed = true;
    };
    layer.release(d.art);
    expect(order).toEqual(["sprite first"]);
    expect(figSprites(app)).toEqual([]);
    expect(() => app.render()).not.toThrow();
  });

  it(
    "an art released without being taken out " + "of the list first never renders destroyed",
    async () => {
      const { app, layer, drawn } = await rig();
      const a = drawn("cabin", "mira");
      const b = drawn("cabin", "lili");
      layer.draw([a, b]);
      layer.release(a.art);
      expect(() => app.render()).not.toThrow();
      expect(app.renderErrors).toEqual([]);
      expect(figSprites(app).map((s) => s.url)).toEqual(["fig/cabinlili"]);
      layer.draw([b]);
      expect(b.art.destroyed).toBe(false);
    },
  );

  it("an art that was never drawn can be released: its texture is destroyed", async () => {
    const { layer, drawn } = await rig();
    const d = drawn("cabin", "dani");
    expect(() => layer.release(d.art)).not.toThrow();
    expect(d.art.destroyed).toBe(true);
  });

  it(
    "every texture is destroyed exactly once " + "over a whole life of draws and releases",
    async () => {
      const { app, layer, drawn } = await rig();
      const calls = new Map<any, number>();
      const mk = (scene: string, file: "mira" | "lili" | "dani") => {
        const d = drawn(scene, file);
        const real = d.art.destroy as () => void;
        d.art.destroy = () => {
          calls.set(d.art, (calls.get(d.art) ?? 0) + 1);
          real();
        };
        return d;
      };
      const a = mk("cabin", "mira");
      const b = mk("cabin", "lili");
      const c = mk("cabin", "dani");
      layer.draw([a, b, c]);
      layer.draw([a, c]);
      layer.release(b.art);
      layer.draw([]);
      layer.release(a.art);
      layer.release(c.art);
      expect([...calls.values()]).toEqual([1, 1, 1]);
      expect(figSprites(app)).toEqual([]);
      expect(app.renderErrors).toEqual([]);
    },
  );
});
