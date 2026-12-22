/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sceneLoadData } from "../src/game/scene-art";
import { coverFit } from "../src/game/scene-fit";
import { splitSvg } from "../src/game/svg-parts";
import { createSceneLayer } from "../src/render/scene-layer";
import { drawInParts, type PartsDeps } from "../src/render/svg-parts-loader";
import {
  HOPE_BAND_NAMES,
  INSIDE_LOW_SHEET,
  lightModule,
  NONE,
  sameSheet,
  sheetOf,
  sheetsIn,
  variantModule,
} from "./helpers/light";
import { settle } from "./helpers/main-rig";
import {
  cache,
  filteredNodes,
  loadCalls,
  makeApp,
  oddBlends,
  renderCalls,
  RenderTexture,
  resetPixi,
  spritesOf,
} from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #76 AC 9 to 11, 22, 29, 30 on the Pixi side: the scene layer draws the light as its own stage
// child over the scene (and under the figures), fades it with the picture, and loads band
// variants. Strict Pixi fake, no canvas.

const URLS = new Map(
  ["default", "cabin", "wood_path", "wood_road", "cart_camp"].map((n) => [
    n + ".svg",
    "/assets/" + n + "-x1.svg",
  ]),
);
const CABIN = "/assets/cabin-x1.svg";
const resolutionAt = (w: number, h: number): number =>
  Math.min(2, Math.ceil(coverFit(w, h).scale * 4) / 4);

function rig() {
  const app = makeApp();
  const layer = createSceneLayer(app, URLS) as any;
  const sheets = () => sheetsIn(app.stage);
  const pictures = () => spritesOf(app.stage).filter((s) => s.url !== "white" && s.visible);
  return { app, layer, sheets, pictures };
}

beforeEach(() => resetPixi());
afterEach(() => vi.restoreAllMocks());

describe("AC 9: one sheet over the scene picture", () => {
  it("is its own stage child right after the scene container", async () => {
    const { app, layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg"), 0, "low");
    expect(app.stage.children).toHaveLength(2);
    expect(spritesOf(app.stage.children[0]).map((s) => s.url)).toEqual([CABIN]);
    expect(sheetsIn(app.stage.children[0])).toEqual([]);
    expect(sheets()).toHaveLength(1);
    expect(sheetsIn(app.stage.children[1])).toHaveLength(1);
  });

  it.each(["low", "steady", "bright"] as const)("%s: covers the screen", async (band) => {
    const { layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg"), 0, band);
    const got = sheets();
    expect(got).toHaveLength(1);
    expect(sameSheet(got[0], await sheetOf(band), band)).toBe("");
    expect([got[0]?.x, got[0]?.y]).toEqual([0, 0]);
    expect(got[0]?.w).toBeGreaterThanOrEqual(1000);
    expect(got[0]?.h).toBeGreaterThanOrEqual(600);
  });

  it("is refitted on a resize", async () => {
    const { app, layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg"), 0, "low");
    app.resize(500, 900);
    expect(sheets()[0]?.w).toBeGreaterThanOrEqual(500);
    expect(sheets()[0]?.h).toBeGreaterThanOrEqual(900);
  });

  it("without a band there is no light (today's behaviour)", async () => {
    const { layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg"), 0);
    expect(sheets()).toEqual([]);
  });

  it("there is no light over the flat colour", async () => {
    const { layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg"), 0, "low");
    expect(sheets()).toHaveLength(1);
    layer.show(null, 0, "low");
    expect(sheets()).toEqual([]);
  });
});

describe("AC 11: the light is part of the 400 ms fade", () => {
  it("picture and light move with the same progress", async () => {
    const { mixSheets } = await lightModule();
    const { app, layer, sheets, pictures } = rig();
    const a = await layer.load("cabin.svg", "steady");
    const b = await layer.load("cabin.svg", "bright");
    const from = await sheetOf("steady");
    const to = await sheetOf("bright");
    layer.show(a, 0, "steady");
    layer.show(b, 400, "bright");
    expect(sameSheet(sheets()[0], from, "start")).toBe("");
    for (const [at, p] of [
      [100, 0.25],
      [200, 0.5],
      [300, 0.75],
    ] as const) {
      app.frame(100);
      expect(sheets()).toHaveLength(1);
      expect(sameSheet(sheets()[0], mixSheets(from, to, p), at + " ms")).toBe("");
      expect(pictures().at(-1)?.alpha).toBeCloseTo(p, 6);
    }
    app.frame(100);
    expect(sameSheet(sheets()[0], to, "end")).toBe("");
    expect(pictures()).toHaveLength(1);
    expect(app.ticker.started).toBe(false);
  });

  it("the same picture with a new band fades only the light", async () => {
    const { mixSheets } = await lightModule();
    const { app, layer, sheets, pictures } = rig();
    const art = await layer.load("wood_road.svg");
    layer.show(art, 0, "low");
    layer.show(art, 400, "steady");
    app.frame(200);
    const want = mixSheets(await sheetOf("low"), await sheetOf("steady"), 0.5);
    expect(sameSheet(sheets()[0], want)).toBe("");
    expect(pictures().map((s) => s.alpha)).toEqual([1]);
    app.frame(200);
    expect(sameSheet(sheets()[0], await sheetOf("steady"))).toBe("");
    expect(pictures()).toHaveLength(1);
  });

  it("with a fade of 0 (reduced motion) the light switches at once", async () => {
    const { app, layer, sheets } = rig();
    const art = await layer.load("wood_road.svg");
    layer.show(art, 0, "low");
    layer.show(art, 0, "bright");
    expect(sameSheet(sheets()[0], await sheetOf("bright"))).toBe("");
    expect(app.ticker.started).toBe(false);
  });

  it("after the flat colour the light comes in with the picture, from no other band", async () => {
    const { mixSheets } = await lightModule();
    const { app, layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg", "bright"), 0, "bright");
    layer.show(null, 0, "bright");
    layer.show(await layer.load("wood_road.svg"), 400, "low");
    app.frame(200);
    const want = mixSheets(NONE, await sheetOf("low"), 0.5);
    expect(sameSheet(sheets()[0], want)).toBe("");
  });

  it("AC 31: a newer target during a fade starts from the old target, one fade", async () => {
    const { mixSheets } = await lightModule();
    const { app, layer, sheets, pictures } = rig();
    const a = await layer.load("cabin.svg");
    const b = await layer.load("cabin.svg", "steady");
    const c = await layer.load("wood_path.svg", "bright");
    layer.show(a, 0, "low");
    layer.show(b, 400, "steady");
    app.frame(100);
    layer.show(c, 400, "bright");
    expect(sameSheet(sheets()[0], await sheetOf("steady"), "the jump")).toBe("");
    expect(pictures().map((s) => s.alpha)).toEqual([1, 0]);
    app.frame(200);
    const want = mixSheets(await sheetOf("steady"), await sheetOf("bright"), 0.5);
    expect(sameSheet(sheets()[0], want)).toBe("");
    app.frame(200);
    expect(pictures()).toHaveLength(1);
    expect(sameSheet(sheets()[0], await sheetOf("bright"))).toBe("");
    expect(app.renderErrors).toEqual([]);
  });

  it("AC 29: at rest nothing runs, and the same band again starts no fade", async () => {
    const { app, layer, sheets } = rig();
    const art = await layer.load("cabin.svg");
    layer.show(art, 400, "low");
    app.frame(400);
    expect(sheets()).toHaveLength(1);
    expect(app.ticker.started).toBe(false);
    layer.show(art, 400, "low");
    expect(app.ticker.started).toBe(false);
  });
});

// The scene layer takes the form as the fourth argument of show, only for an inside picture.
describe("AC 9 and 11: the inside and outside form of the light", () => {
  it("inside low is one sheet, drawn with normal blending", async () => {
    const { layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg"), 0, "low", "inside");
    expect(sheets()).toHaveLength(1);
    expect(sameSheet(sheets()[0], INSIDE_LOW_SHEET)).toBe("");
    expect(sheets()[0]?.blendMode).toBe("normal");
  });

  it.each(["steady", "bright"] as const)("%s: inside draws the outside sheet", async (band) => {
    const { layer, sheets } = rig();
    layer.show(await layer.load("cabin.svg"), 0, band, "inside");
    expect(sheets()).toHaveLength(1);
    expect(sameSheet(sheets()[0], await sheetOf(band))).toBe("");
  });

  it.each(["outside to inside", "inside to outside"])(
    "%s at the same band: picture and light in one 400 ms fade",
    async (way) => {
      const { mixSheets } = await lightModule();
      const { app, layer, sheets, pictures } = rig();
      const out = { art: await layer.load("wood_path.svg"), sheet: await sheetOf("low") };
      const room = { art: await layer.load("cabin.svg"), sheet: INSIDE_LOW_SHEET, form: "inside" };
      const [a, b] = way === "outside to inside" ? [out, room] : [room, out];
      const show = (s: { art: unknown; form?: string }, ms: number): void => {
        if (s.form) layer.show(s.art, ms, "low", s.form);
        else layer.show(s.art, ms, "low");
      };
      show(a as typeof room, 0);
      show(b as typeof room, 400);
      expect(sameSheet(sheets()[0], (a as typeof room).sheet, "start")).toBe("");
      for (const p of [0.25, 0.5, 0.75]) {
        app.frame(100);
        expect(sheets()).toHaveLength(1);
        const want = mixSheets((a as typeof room).sheet, (b as typeof room).sheet, p);
        expect(sameSheet(sheets()[0], want, String(p))).toBe("");
        expect(pictures().at(-1)?.alpha).toBeCloseTo(p, 6);
      }
      app.frame(100);
      expect(sameSheet(sheets()[0], (b as typeof room).sheet, "end")).toBe("");
      expect(pictures()).toHaveLength(1);
      expect(app.ticker.started).toBe(false);
    },
  );

  it("back to the outside picture during the fade restores the outside light", async () => {
    const { app, layer, sheets, pictures } = rig();
    const out = await layer.load("wood_path.svg");
    const room = await layer.load("cabin.svg");
    layer.show(out, 0, "low");
    layer.show(room, 400, "low", "inside");
    app.frame(100);
    layer.show(out, 400, "low");
    expect(sameSheet(sheets()[0], await sheetOf("low"))).toBe("");
    expect(pictures().map((s) => s.alpha)).toEqual([1]);
    expect(app.ticker.started).toBe(false);
    expect(app.renderErrors).toEqual([]);
  });

  it("back to the inside picture during the fade restores the inside light", async () => {
    const { app, layer, sheets } = rig();
    const out = await layer.load("wood_path.svg");
    const room = await layer.load("cabin.svg");
    layer.show(room, 0, "low", "inside");
    layer.show(out, 400, "low");
    app.frame(100);
    layer.show(room, 400, "low", "inside");
    expect(sameSheet(sheets()[0], INSIDE_LOW_SHEET)).toBe("");
  });

  it("with reduced motion (a fade of 0) the form switches at once", async () => {
    const { app, layer, sheets } = rig();
    const out = await layer.load("wood_path.svg");
    const room = await layer.load("cabin.svg");
    layer.show(out, 0, "low");
    layer.show(room, 0, "low", "inside");
    expect(sameSheet(sheets()[0], INSIDE_LOW_SHEET)).toBe("");
    layer.show(out, 0, "low");
    expect(sameSheet(sheets()[0], await sheetOf("low"))).toBe("");
    expect(app.ticker.started).toBe(false);
  });

  it("one sheet in every form, band and phase", async () => {
    const { app, layer, sheets } = rig();
    const out = await layer.load("wood_path.svg");
    const room = await layer.load("cabin.svg");
    for (const band of HOPE_BAND_NAMES) {
      for (const inside of [true, false]) {
        if (inside) layer.show(room, 400, band, "inside");
        else layer.show(out, 400, band);
        const what = band + (inside ? " inside" : " outside");
        expect(sheets().length, what + " start").toBeLessThanOrEqual(1);
        app.frame(200);
        expect(sheets(), what + " fading").toHaveLength(1);
        expect(filteredNodes(app.stage), what).toEqual([]);
        expect(oddBlends(app.stage), what).toEqual([]);
        app.frame(200);
        expect(sheets(), what + " rest").toHaveLength(1);
      }
    }
  });
});

describe("AC 30: the light costs no memory of its own", () => {
  it("sets no filter, no odd blend mode and makes no texture or render texture", async () => {
    const make = vi.spyOn(RenderTexture, "create");
    const { app, layer, sheets } = rig();
    const art = await layer.load("wood_road.svg");
    const loads = loadCalls.length;
    const textures = Object.keys(cache).length;
    for (const band of ["low", "steady", "bright"] as const) {
      layer.show(art, 400, band);
      app.frame(200);
      expect(filteredNodes(app.stage), band).toEqual([]);
      expect(oddBlends(app.stage), band).toEqual([]);
      app.frame(200);
      expect(sheets(), band).toHaveLength(1);
    }
    expect(make).not.toHaveBeenCalled();
    expect(renderCalls).toEqual([]);
    expect(loadCalls).toHaveLength(loads);
    expect(Object.keys(cache)).toHaveLength(textures);
  });

  it("the light code creates no texture, filter, gradient or Graphics", () => {
    const src = readFileSync("src/render/light-layer.ts", "utf8");
    expect(src).not.toMatch(/RenderTexture|Filter|Gradient|Graphics|createElement|blendMode/u);
  });
});

describe("AC 22 and 30: loading a band variant", () => {
  it("has its own cache key and goes through the svgParts parser with the variant", async () => {
    const { layer } = rig();
    const low = await layer.load("cabin.svg");
    const bright = await layer.load("cabin.svg", "bright");
    const steady = await layer.load("cabin.svg", "steady");
    expect(new Set([low, bright, steady]).size).toBe(3);
    expect(loadCalls.map((c) => c.src)).toEqual([CABIN, CABIN + "#bright", CABIN + "#steady"]);
    expect(loadCalls[0]?.parser).toBe("loadSvg");
    expect(loadCalls[0]?.data).toEqual(sceneLoadData(resolutionAt(1000, 600)));
    expect(loadCalls[1]?.parser).toBe("svgParts");
    expect(loadCalls[1]?.data).toEqual({
      ...sceneLoadData(resolutionAt(1000, 600)),
      variant: "bright",
    });
  });

  it("wood_path keeps its cut with a variant", async () => {
    const { layer } = rig();
    await layer.load("wood_path.svg", "steady");
    expect(loadCalls[0]?.data).toEqual({
      ...sceneLoadData(resolutionAt(1000, 600)),
      cut: { before: "pines_left", inside: ["mid"] },
      variant: "steady",
    });
  });

  it("a variant has the pixel size of the first load of that file, also after a resize", async () => {
    const { app, layer } = rig();
    const first = await layer.load("cabin.svg");
    layer.release(first);
    await settle();
    app.resize(2000, 1200);
    expect(resolutionAt(2000, 1200)).not.toBe(resolutionAt(1000, 600));
    await layer.load("cabin.svg", "bright");
    expect(loadCalls.at(-1)?.data.resolution).toBe(resolutionAt(1000, 600));
  });

  it("two users of one picture: a release while on screen counts down, the last one stays", async () => {
    const { layer } = rig();
    const a = await layer.load("cabin.svg");
    const b = await layer.load("cabin.svg");
    layer.show(a, 0);
    layer.release(b);
    await settle();
    expect(a.destroyed).toBe(false);
    layer.release(a);
    await settle();
    expect(a.destroyed).toBe(false);
    layer.show(null, 0);
    await settle();
    expect(Object.keys(cache)).toEqual([]);
  });
});

describe("AC 22: the draw makes the variant from the whole file text", () => {
  const read = (n: string): string => readFileSync(`src/assets/scenes/${n}.svg`, "utf8");
  async function decoded(name: string, data: object): Promise<string[]> {
    const seen: string[] = [];
    const deps: PartsDeps<object, object> = {
      text: () => Promise.resolve(read(name)),
      decode: (svg) => {
        seen.push(svg);
        return Promise.resolve({});
      },
      canvas: () => ({}),
      draw: () => undefined,
      free: () => undefined,
      nextTask: () => Promise.resolve(),
    };
    await drawInParts("/u.svg", { resolution: 1, width: 1600, height: 1200, ...data } as any, deps);
    return seen;
  }

  it("one part: the decoded text is sceneVariant of the file", async () => {
    const { sceneVariant } = await variantModule();
    expect(await decoded("cabin", { variant: "bright" })).toEqual([
      sceneVariant(read("cabin"), "bright"),
    ]);
  });

  it("two parts: the split of the variant", async () => {
    const { sceneVariant } = await variantModule();
    const cut = { before: "pines_left", inside: ["mid"] };
    const want = splitSvg(sceneVariant(read("wood_path"), "steady"), cut);
    expect(want).toHaveLength(2);
    expect(await decoded("wood_path", { variant: "steady", cut })).toEqual(want);
  });
});
