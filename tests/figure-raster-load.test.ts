/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FIGURE_BOXES } from "../src/game/figure-placement";
import { createFigureRaster, figureResolution } from "../src/render/figure-raster";

vi.mock("pixi.js", () => ({ Texture: { from: (canvas: unknown) => ({ canvas }) } }));

// #107 AC 9 (ADR 0009 point 6): load() of the figure raster with a stubbed fetch, Image and
// canvas: the look asked for is the look decoded, hidden looks are dropped, the picture is cropped
// to the box and drawn at the pixels figureResolution gives, the file text is fetched once.

const SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">',
  '<g id="look_gaunt_body"><path d="M1 1"/></g>',
  '<g id="look_worn_body"><path d="M2 2"/></g>',
  '<g id="look_mended_body"><path d="M3 3"/></g>',
  "</svg>",
].join("\n");

const spec = (look: string, file = "mira"): any => ({
  file,
  entry: file,
  look,
  place: { x: 860, y: 754, scale: 0.85 },
});

let srcs: string[];
let fetches: string[];
let draws: unknown[][];
let canvases: { width: number; height: number }[];
let fetchOk: boolean;
let imageFails: boolean;

beforeEach(() => {
  srcs = [];
  fetches = [];
  draws = [];
  canvases = [];
  fetchOk = true;
  imageFails = false;
  vi.stubGlobal("fetch", (url: string) => {
    fetches.push(url);
    return Promise.resolve({
      ok: fetchOk,
      status: fetchOk ? 200 : 404,
      text: () => Promise.resolve(SVG),
    });
  });
  vi.stubGlobal(
    "Image",
    class {
      onload: (() => void) | undefined;
      onerror: (() => void) | undefined;
      set src(v: string) {
        srcs.push(v);
        queueMicrotask(() => (imageFails ? this.onerror?.() : this.onload?.()));
      }
    },
  );
  vi.stubGlobal("document", {
    createElement: () => {
      const c = {
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: (...a: unknown[]) => draws.push(a) }),
      };
      canvases.push(c);
      return c;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

const app = (w = 360, h = 640, dpr = 2): any => ({
  screen: { width: w, height: h },
  renderer: { resolution: dpr },
});
const decoded = (i = srcs.length - 1): string =>
  decodeURIComponent((srcs[i] as string).replace(/^data:image\/svg\+xml;charset=utf-8,/, ""));

describe("createFigureRaster.load", () => {
  it.each(["gaunt", "worn", "mended"])("decodes the %s look and only that look", async (look) => {
    await createFigureRaster(app()).load(spec(look));
    const svg = decoded();
    expect(svg).toContain(`id="look_${look}_body"`);
    expect(svg.match(/id="look_/g)).toHaveLength(1);
  });

  it("crops to the figure box and draws at the pixels of figureResolution", async () => {
    const box = FIGURE_BOXES.mira as { x: number; y: number; w: number; h: number };
    const res = figureResolution(360, 640, 2, 0.85);
    const w = Math.ceil(box.w * res);
    const h = Math.ceil(box.h * res);
    const tex: any = await createFigureRaster(app()).load(spec("worn"));
    expect(decoded()).toContain(
      `viewBox="${box.x} ${box.y} ${box.w} ${box.h}" width="${w}" height="${h}"`,
    );
    expect(canvases).toHaveLength(1);
    expect([canvases[0]?.width, canvases[0]?.height]).toEqual([w, h]);
    expect(draws).toHaveLength(1);
    expect(draws[0]?.slice(1)).toEqual([0, 0, w, h]);
    expect(tex.canvas).toBe(canvases[0]);
  });

  it("fetches a file once for all its looks and loads", async () => {
    const raster = createFigureRaster(app());
    await raster.load(spec("worn"));
    await raster.load(spec("mended"));
    await raster.load(spec("worn"));
    expect(fetches).toHaveLength(1);
    expect(srcs).toHaveLength(3);
  });

  it("a failed fetch rejects, and the next load fetches again", async () => {
    const raster = createFigureRaster(app());
    fetchOk = false;
    await expect(raster.load(spec("worn"))).rejects.toThrow(/HTTP 404/);
    fetchOk = true;
    await raster.load(spec("worn"));
    expect(fetches).toHaveLength(2);
  });

  it("a picture that fails to decode rejects and makes no texture", async () => {
    imageFails = true;
    await expect(createFigureRaster(app()).load(spec("worn"))).rejects.toThrow(/failed to decode/);
    expect(canvases).toEqual([]);
  });

  it("a file without a box rejects before anything is fetched", async () => {
    await expect(createFigureRaster(app()).load(spec("worn", "patch"))).rejects.toThrow(
      /no figure box/,
    );
    expect(fetches).toEqual([]);
  });
});
