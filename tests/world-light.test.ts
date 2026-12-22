import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bandModule,
  formModule,
  HOPE_BAND_NAMES,
  INSIDE_LOW_SHEET,
  insideValues,
  lightModule,
  lightValues,
  NONE,
  type Sheet,
  type WorldLight,
} from "./helpers/light";

// #76 AC 9 (tested part): the light values, their order and caps, and the one flat sheet the four
// layers are folded into (technical plan, "Light technique"). The values are the owner's look
// judgment: the outside ones are pinned as approved on the stills of cfc67a8, and the inside low as
// picked (option D, technical plan amendment 2).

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

describe("AC 9: the outside values are the approved ones", () => {
  it("WORLD_LIGHTS is unchanged since the owner approved the stills of cfc67a8", async () => {
    const { WORLD_LIGHTS } = await lightValues();
    expect(WORLD_LIGHTS).toEqual({
      low: { fog: 0.14, saturation: 0.8, darkness: 0.22, warmth: 0 },
      steady: { fog: 0.08, saturation: 0.9, darkness: 0.1, warmth: 0.01 },
      bright: { fog: 0.02, saturation: 1, darkness: 0.02, warmth: 0.06 },
    });
  });

  it.each(HOPE_BAND_NAMES)("%s: the outside form, also when no form is given", async (band) => {
    const { worldLight } = await formModule();
    const { WORLD_LIGHTS } = await lightValues();
    expect(worldLight(band)).toEqual(WORLD_LIGHTS[band]);
    expect(worldLight(band, "outside")).toEqual(WORLD_LIGHTS[band]);
  });
});

describe("AC 9: which pictures are inside", () => {
  /** Every scene id that has a picture (manor_gate.hu is a language file of manor_gate). */
  const ids = readdirSync("src/assets/scenes")
    .filter((f) => f.endsWith(".svg"))
    .map((f) => f.split(".")[0] as string);

  it.each(["cabin", "cabin_loft"])("%s is inside", async (id) => {
    const { lightForm } = await formModule();
    expect(lightForm(id)).toBe("inside");
  });

  it("every other scene, default and an unknown id are outside", async () => {
    const { lightForm } = await formModule();
    const others = ids.filter((id) => id !== "cabin" && id !== "cabin_loft");
    expect(others).toContain("default");
    for (const id of [...others, "nowhere", "cabin_cellar", ""])
      expect(lightForm(id), id).toBe("outside");
  });

  it("the inside list is exactly cabin and cabin_loft, each with a picture", async () => {
    const { INSIDE_SCENES } = await insideValues();
    expect([...INSIDE_SCENES].sort()).toEqual(["cabin", "cabin_loft"]);
    for (const id of INSIDE_SCENES)
      expect(existsSync("src/assets/scenes/" + id + ".svg"), id).toBe(true);
  });
});

describe("AC 9: the inside form", () => {
  /** A pixel lit by the inside light of a band, drawn with normal blending. */
  const lit = async (
    band: (typeof HOPE_BAND_NAMES)[number],
    pixel: number[],
  ): Promise<number[]> => {
    const { worldLight, lightSheet } = await formModule();
    const s = lightSheet(worldLight(band, "inside"));
    return over(pixel, channels(s.colour), s.alpha);
  };

  it.each([
    [0, "low"],
    [2, "low"],
    [3, "steady"],
    [5, "steady"],
    [6, "bright"],
    [10, "bright"],
  ] as const)("hope %s gets the inside light of %s", async (hope, band) => {
    const { hopeBand } = await bandModule();
    const { worldLight } = await formModule();
    const { INSIDE_LIGHTS } = await insideValues();
    expect(worldLight(hopeBand(hope), "inside")).toEqual(INSIDE_LIGHTS[band]);
  });

  it.each(["steady", "bright"] as const)("%s is the same inside as outside", async (band) => {
    const { INSIDE_LIGHTS, WORLD_LIGHTS } = await insideValues();
    expect(INSIDE_LIGHTS[band]).toEqual(WORLD_LIGHTS[band]);
  });

  it("low is inside steady plus a dim of 0.2 over a black layer", async () => {
    const { INSIDE_LIGHTS, INSIDE_LOW_DIM, LIGHT_COLOURS } = await insideValues();
    expect(INSIDE_LOW_DIM).toBe(0.2);
    expect(INSIDE_LIGHTS.low).toEqual({ ...INSIDE_LIGHTS.steady, dim: INSIDE_LOW_DIM });
    expect(LIGHT_COLOURS.dim).toBe(0x000000);
  });

  it("the low sheet is 0x3d3e3f at alpha 0.4098", async () => {
    const { worldLight, lightSheet } = await formModule();
    const sheet = lightSheet(worldLight("low", "inside"));
    channels(sheet.colour).forEach((c, i) =>
      expect(Math.abs(c - (channels(INSIDE_LOW_SHEET.colour)[i] as number))).toBeLessThanOrEqual(1),
    );
    expect(Math.abs(sheet.alpha - INSIDE_LOW_SHEET.alpha)).toBeLessThanOrEqual(0.0005);
  });

  it.each([
    ["black", [0, 0, 0], 1],
    ["white", [255, 255, 255], 1],
    ["a red", [200, 40, 90], 1.5],
    ["a wood brown", [120, 82, 50], 1.5],
    ["a pale blue", [170, 200, 230], 1.5],
  ] as const)("on %s, low is 0.80 times steady on every channel", async (_name, pixel, limit) => {
    const low = await lit("low", [...pixel]);
    const steady = await lit("steady", [...pixel]);
    low.forEach((v, i) =>
      expect(Math.abs(v - 0.8 * (steady[i] as number))).toBeLessThanOrEqual(limit),
    );
  });

  it("on white each channel strictly rises from low to steady to bright", async () => {
    const white = [255, 255, 255];
    const [low, steady, bright] = await Promise.all(
      HOPE_BAND_NAMES.map((band) => lit(band, white)),
    );
    for (let i = 0; i < 3; i++) {
      expect(steady?.[i]).toBeGreaterThan(low?.[i] as number);
      expect(bright?.[i]).toBeGreaterThan(steady?.[i] as number);
    }
  });

  it("every constant is inside its named cap", async () => {
    const { INSIDE_LIGHTS } = await insideValues();
    const { WARMTH_MAX } = await lightValues();
    for (const band of HOPE_BAND_NAMES) {
      for (const [k, v] of Object.entries(INSIDE_LIGHTS[band])) {
        expect(v, band + " " + k).toBeGreaterThanOrEqual(0);
        expect(v, band + " " + k).toBeLessThanOrEqual(1);
      }
      expect(INSIDE_LIGHTS[band].warmth, band).toBeLessThanOrEqual(WARMTH_MAX);
    }
    expect(INSIDE_LIGHTS.low.dim).toBeGreaterThan(0);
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
