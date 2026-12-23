/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { createIntroStage } from "../src/render/intro-stage";
import { createSceneLayer } from "../src/render/scene-layer";
import { sameSheet, sheetOf, sheetsIn, NONE, lightModule } from "./helpers/light";
import { Container, decodeLog, makeApp, resetPixi, Sprite } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #76 AC 25 (ADR 0009 point 7) on the strict Pixi fake: the intro pictures lie above the world
// light; in the 4 to 5 fade still 4 lies above the old light and the new light comes in with
// cart_camp.

const URLS = new Map(
  ["default", "cart_camp", "wood_road"].map((n) => [n + ".svg", "/assets/" + n + "-x1.svg"]),
);

beforeEach(() => resetPixi());

function rig() {
  const app = makeApp();
  const layer = createSceneLayer(app, URLS) as any;
  return { app, layer };
}

describe("AC 25: stills, snow and white are above the light", () => {
  it("every container of the intro stage comes after the light", async () => {
    const { app, layer } = rig();
    layer.show(await layer.load("wood_road.svg"), 0, "low");
    expect(app.stage.children).toHaveLength(2);
    const [scene, light] = app.stage.children;
    createIntroStage(app, layer);
    expect(app.stage.children.length).toBeGreaterThan(2);
    expect(app.stage.children[0]).toBe(scene);
    expect(app.stage.children[1]).toBe(light);
    expect(sheetsIn(light)).toHaveLength(1);
  });
});

describe("AC 25: still 4 in the fade from 4 to 5", () => {
  /** The guest under the fading picture, as the intro stage puts it there. */
  async function fade() {
    const { app, layer } = rig();
    layer.show(await layer.load("wood_road.svg"), 0, "low");
    layer.show(await layer.load("cart_camp.svg"), 400, "low");
    const guest = new Container();
    const still = new Sprite({ url: "beat_4", width: 2000, destroyed: false });
    guest.addChild(still);
    expect(layer.under(guest)).toBe(true);
    expect(app.stage.children, "the scene and its light").toHaveLength(2);
    return { app, layer, guest, scene: app.stage.children[0] };
  }
  const top = (app: any) => sheetsIn(app.stage.children[1]);

  it("the old light lies right below the guest, the top light comes in from nothing", async () => {
    const { mixSheets } = await lightModule();
    const { app, guest, scene } = await fade();
    const i = scene.children.indexOf(guest);
    const old = sheetsIn(scene.children[i - 1]);
    expect(old).toHaveLength(1);
    expect(sameSheet(old[0], await sheetOf("low"), "old")).toBe("");
    expect(sheetsIn(guest)).toEqual([]);
    app.frame(0);
    expect(top(app)).toEqual([]);
    app.frame(200);
    const half = mixSheets(NONE, await sheetOf("low"), 0.5);
    expect(sameSheet(top(app)[0], half, "half")).toBe("");
  });

  it("at the end one sheet is left, the second is gone", async () => {
    const { app, scene } = await fade();
    app.frame(400);
    expect(sheetsIn(scene)).toEqual([]);
    expect(top(app)).toHaveLength(1);
    expect(sameSheet(top(app)[0], await sheetOf("low"))).toBe("");
  });

  it("a settle (Skip) leaves the same", async () => {
    const { app, layer, scene } = await fade();
    layer.settle();
    expect(sheetsIn(scene)).toEqual([]);
    expect(sameSheet(top(app)[0], await sheetOf("low"))).toBe("");
  });
});

describe("AC 25 and 30: cart_camp loaded ahead by the intro is the story's picture", () => {
  it("is decoded once for the intro and the first story want at low", async () => {
    const flush = async (): Promise<void> => {
      for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
    };
    const { layer } = rig();
    const d = new SceneDisplay<any>({
      files: new Set(URLS.keys()),
      load: ((...a: any[]) => layer.load(...a)) as any,
      show: ((...a: any[]) => layer.show(...a)) as any,
      release: (a) => layer.release(a),
      onShown() {},
      reducedMotion: () => false,
    }) as any;
    d.reset(false);
    d.keepPrevious(false);
    await d.preload("cart_camp", "en", "low");
    void d.want("cart_camp", "en", { band: "low" });
    await flush();
    d.keepPrevious(true);
    void d.want("cart_camp", "en", { band: "low" });
    await flush();
    expect(decodeLog.filter((u) => u.includes("cart_camp"))).toHaveLength(1);
  });
});
