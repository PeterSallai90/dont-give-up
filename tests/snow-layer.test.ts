/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { mod } from "./helpers/intro-api";
import { loadValues } from "./helpers/snow-api";
import { Container } from "./helpers/fake-pixi";

vi.mock("pixi.js", async () => await import("./helpers/fake-pixi"));

// Issue #100 AC 6.1, 6.2 and 6.5 (the Pixi side): the snow layer on the fake Pixi. Plan, 1D:
// createSnowLayer(app) returns SnowView & { container }; one small texture made once, a pool of at
// most SNOW_MAX_FLAKES sprites; container.eventMode "none"; end() destroys everything once.
const make = async (app: any): Promise<any> =>
  (
    await mod<{ createSnowLayer(app: unknown): unknown }>("src/render/snow-layer.ts", [
      "createSnowLayer",
    ])
  ).createSnowLayer(app);
function makeApp(started = false): any {
  const textures: { destroyed: number }[] = [];
  return {
    stage: new Container(),
    screen: { width: 360, height: 640 },
    renderer: {
      texture: {},
      on: () => undefined,
      off: () => undefined,
      generateTexture: () => {
        const tex = {
          destroyed: 0,
          destroy() {
            this.destroyed++;
          },
        };
        textures.push(tex);
        return tex;
      },
    },
    ticker: { started },
    render: vi.fn(),
    textures,
  };
}
const flakes = (n: number): any[] =>
  Array.from({ length: n }, (_, i) => ({ x: 10 + i * 7, y: 5 + i * 3, size: 2, alpha: 0.5 }));
const sprites = (c: any): any[] =>
  c.children.flatMap((k: any) => (k.children?.length ? k.children : [k]));
const shown = (c: any): any[] => sprites(c).filter((s) => s.visible !== false && !s.destroyed);

describe("AC 6.2: fixed on the screen and out of every input", () => {
  it("never takes a tap or key: eventMode none and no interactive children", async () => {
    const layer: any = await make(makeApp());
    expect(layer.container.eventMode).toBe("none");
    expect(layer.container.interactiveChildren).toBe(false);
  });

  it("is never scaled or moved: only the sprite positions change", async () => {
    const layer: any = await make(makeApp());
    for (const n of [5, 12, 3]) {
      layer.set(flakes(n), 1);
      expect([layer.container.position.x, layer.container.position.y]).toEqual([0, 0]);
      expect([layer.container.scale.x, layer.container.scale.y]).toEqual([1, 1]);
    }
  });

  it("the sprites sit where the model puts the flakes, and extra sprites are hidden", async () => {
    const layer: any = await make(makeApp());
    layer.set(flakes(6), 1);
    expect(shown(layer.container)).toHaveLength(6);
    layer.set(flakes(2), 1);
    const live = shown(layer.container);
    expect(live).toHaveLength(2);
    expect(live.map((s: any) => [s.position.x, s.position.y])).toEqual(
      flakes(2).map((f) => [f.x, f.y]),
    );
  });

  it("the pool never grows past SNOW_MAX_FLAKES", async () => {
    const v = await loadValues();
    const layer: any = await make(makeApp());
    layer.set(flakes(v.SNOW_MAX_FLAKES + 50), 1);
    expect(sprites(layer.container).length).toBeLessThanOrEqual(v.SNOW_MAX_FLAKES);
  });

  it("the overall alpha is applied and no flake is fully opaque", async () => {
    const layer: any = await make(makeApp());
    layer.set(flakes(4), 0.5);
    for (const s of shown(layer.container)) {
      expect(s.alpha * (layer.container.alpha ?? 1)).toBeLessThan(1);
    }
  });
});

describe("render: only when needed", () => {
  it("renders once after a set when the Pixi ticker is not running, and not again without a new set", async () => {
    const app = makeApp(false);
    const layer: any = await make(app);
    layer.set(flakes(3), 1);
    layer.render();
    expect(app.render).toHaveBeenCalledTimes(1);
    layer.render();
    expect(app.render).toHaveBeenCalledTimes(1);
  });

  it("does not render itself while the Pixi ticker runs (a backdrop fade renders on its own)", async () => {
    const app = makeApp(true);
    const layer: any = await make(app);
    layer.set(flakes(3), 1);
    layer.render();
    expect(app.render).not.toHaveBeenCalled();
  });
});

describe("AC 6.5 (layer): end leaves nothing", () => {
  it("destroys the sprites, the container and the texture once; later calls are no-ops", async () => {
    const app = makeApp();
    const layer: any = await make(app);
    app.stage.addChild(layer.container);
    layer.set(flakes(8), 1);
    const all = sprites(layer.container);
    layer.end();
    expect(layer.container.destroyed).toBe(true);
    expect(layer.container.parent).toBeNull();
    expect(all.every((s) => s.destroyed)).toBe(true);
    expect(app.textures.every((t: any) => t.destroyed === 1)).toBe(true);
    expect(() => {
      layer.end();
      layer.set(flakes(2), 1);
      layer.render();
    }).not.toThrow();
    expect(app.textures.every((t: any) => t.destroyed === 1)).toBe(true);
    expect(shown(layer.container)).toHaveLength(0);
  });
});
