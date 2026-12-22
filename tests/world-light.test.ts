import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bandModule,
  HOPE_BAND_NAMES,
  lightModule,
  lightValues,
  NONE,
  type Sheet,
  type WorldLight,
} from "./helpers/light";

// #76 AC 9 (tested part): the light values, their order and caps, and the one flat sheet the four
// layers are folded into (technical plan, "Light technique"). The values are not pinned: they are
// the owner's look judgment.

const KEYS: (keyof WorldLight)[] = ["fog", "saturation", "darkness", "warmth"];
const channels = (c: number): number[] => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const over = (pixel: number[], colour: number[], o: number): number[] =>
  pixel.map((p, i) => p * (1 - o) + (colour[i] as number) * o);
const off: WorldLight = { fog: 0, saturation: 1, darkness: 0, warmth: 0 };

describe("AC 9: the values per band", () => {
  it.each([
    [0, "low"],
    [2, "low"],
    [3, "steady"],
    [5, "steady"],
    [6, "bright"],
    [10, "bright"],
  ] as const)("hope %s gets the light of %s", async (hope, band) => {
    const { hopeBand } = await bandModule();
    const { worldLight } = await lightModule();
    const { WORLD_LIGHTS } = await lightValues();
    expect(worldLight(hopeBand(hope))).toEqual(WORLD_LIGHTS[band]);
  });

  it("fog and darkness strictly fall, saturation and warmth strictly rise", async () => {
    const { WORLD_LIGHTS: l } = await lightValues();
    for (const k of ["fog", "darkness"] as const) {
      expect(l.low[k], k).toBeGreaterThan(l.steady[k]);
      expect(l.steady[k], k).toBeGreaterThan(l.bright[k]);
    }
    for (const k of ["saturation", "warmth"] as const) {
      expect(l.low[k], k).toBeLessThan(l.steady[k]);
      expect(l.steady[k], k).toBeLessThan(l.bright[k]);
    }
  });

  it("low and bright differ in every constant", async () => {
    const { WORLD_LIGHTS: l } = await lightValues();
    for (const k of KEYS) expect(l.low[k], k).not.toBe(l.bright[k]);
  });

  it("every constant is inside its named cap", async () => {
    const { WORLD_LIGHTS: l, WARMTH_MAX } = await lightValues();
    expect(WARMTH_MAX).toBeGreaterThan(0);
    expect(WARMTH_MAX).toBeLessThanOrEqual(1);
    for (const band of HOPE_BAND_NAMES) {
      for (const k of KEYS) {
        expect(l[band][k], band + " " + k).toBeGreaterThanOrEqual(0);
        expect(l[band][k], band + " " + k).toBeLessThanOrEqual(1);
      }
      expect(l[band].warmth, band).toBeLessThanOrEqual(WARMTH_MAX);
    }
    // Saturation 1 is the drawn picture: never boosted.
    expect(l.bright.saturation).toBeLessThanOrEqual(1);
  });

  it("the values are in their own file of named constants, the function reads them", () => {
    const src = readFileSync("src/game/world-light.ts", "utf8");
    expect(src).toMatch(/world-light-values/u);
  });
});

describe("AC 9 and 30: the four layers fold into one flat sheet", () => {
  /** The colour of one layer: the sheet of a light that has only this layer. */
  const layerColour = async (one: Partial<WorldLight>): Promise<number[]> => {
    const { lightSheet } = await lightModule();
    return channels(lightSheet({ ...off, ...one }).colour);
  };

  it("a single layer keeps its own opacity", async () => {
    const { lightSheet } = await lightModule();
    expect(lightSheet({ ...off, saturation: 0.6 }).alpha).toBeCloseTo(0.4, 6);
    expect(lightSheet({ ...off, darkness: 0.3 }).alpha).toBeCloseTo(0.3, 6);
    expect(lightSheet({ ...off, fog: 0.2 }).alpha).toBeCloseTo(0.2, 6);
    expect(lightSheet({ ...off, warmth: 0.1 }).alpha).toBeCloseTo(0.1, 6);
  });

  it("the saturation veil is a neutral grey, so it needs no filter", async () => {
    const grey = await layerColour({ saturation: 0.5 });
    expect(new Set(grey).size).toBe(1);
    expect(grey[0]).toBeGreaterThan(0);
    expect(grey[0]).toBeLessThan(255);
  });

  it.each(HOPE_BAND_NAMES)(
    "%s: the sheet over a pixel is grey, shade, fog, warm one by one",
    async (band) => {
      const { lightSheet, worldLight } = await lightModule();
      const light = worldLight(band);
      const grey = await layerColour({ saturation: 0.5 });
      const shade = await layerColour({ darkness: 0.5 });
      const fog = await layerColour({ fog: 0.5 });
      const warm = await layerColour({ warmth: 0.1 });
      const sheet = lightSheet(light);
      for (const pixel of [
        [0, 0, 0],
        [255, 255, 255],
        [200, 40, 90],
      ]) {
        let want = over(pixel, grey, 1 - light.saturation);
        want = over(want, shade, light.darkness);
        want = over(want, fog, light.fog);
        want = over(want, warm, light.warmth);
        const got = over(pixel, channels(sheet.colour), sheet.alpha);
        got.forEach((v, i) => expect(Math.abs(v - (want[i] as number))).toBeLessThan(1.5));
      }
    },
  );

  it("no layer at all is alpha 0 (not drawn)", async () => {
    const { lightSheet } = await lightModule();
    expect(lightSheet(off).alpha).toBe(0);
  });
});

describe("AC 11: mixSheets mixes the premultiplied sheets linearly", () => {
  const a: Sheet = { colour: 0x204060, alpha: 0.4 };
  const b: Sheet = { colour: 0xc08040, alpha: 0.1 };

  it.each([0, 0.25, 0.5, 1])("at %s a pixel is the mix of the two lit pixels", async (p) => {
    const { mixSheets } = await lightModule();
    const m = mixSheets(a, b, p);
    const pixel = [120, 200, 10];
    const lit = (s: Sheet): number[] => over(pixel, channels(s.colour), s.alpha);
    const want = lit(a).map((v, i) => v * (1 - p) + (lit(b)[i] as number) * p);
    over(pixel, channels(m.colour), m.alpha).forEach((v, i) =>
      expect(Math.abs(v - (want[i] as number))).toBeLessThan(1.5),
    );
  });

  it("from nothing it keeps the colour and grows the alpha", async () => {
    const { mixSheets } = await lightModule();
    const half = mixSheets(NONE, a, 0.5);
    expect(half.alpha).toBeCloseTo(0.2, 6);
    expect(half.colour).toBe(a.colour);
    expect(mixSheets(NONE, NONE, 0.5).alpha).toBe(0);
  });
});
