/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
// The API of #76 as the tests use it (technical plan, section 3). The new modules are loaded by
// path: a missing module fails the test that needs it, typecheck stays green.
import { mod } from "./intro-api";
import { Sprite, Texture } from "./strict-pixi";

export type HopeBand = "low" | "steady" | "bright";
export const HOPE_BAND_NAMES: readonly HopeBand[] = ["low", "steady", "bright"];
export interface WorldLight {
  fog: number;
  saturation: number;
  darkness: number;
  warmth: number;
}
/** A light of the inside form: inside low is inside steady plus `dim`, a black layer on top. */
export interface FormLight extends WorldLight {
  dim?: number;
}
export type LightForm = "outside" | "inside";
export interface FormApi {
  lightForm(sceneId: string): LightForm;
  worldLight(band: HopeBand, form?: LightForm): FormLight;
  lightSheet(light: FormLight): Sheet;
}
export interface InsideValues {
  WORLD_LIGHTS: Record<HopeBand, FormLight>;
  INSIDE_LIGHTS: Record<HopeBand, FormLight>;
  INSIDE_LOW_DIM: number;
  INSIDE_SCENES: ReadonlySet<string>;
  LIGHT_COLOURS: { dim: number };
}
/** The inside low sheet of the owner's pick (option D, AC 9), as fixed numbers. */
export const INSIDE_LOW_SHEET = { colour: 0x3d3e3f, alpha: 0.4098 } as const;
export interface Sheet {
  colour: number;
  alpha: number;
}
export interface LightApi {
  worldLight(band: HopeBand): WorldLight;
  lightSheet(light: WorldLight): Sheet;
  mixSheets(from: Sheet, to: Sheet, p: number): Sheet;
}
export interface LightValues {
  WORLD_LIGHTS: Record<HopeBand, WorldLight>;
  WARMTH_MAX: number;
}

export const bandModule = () =>
  mod<{ HOPE_BANDS: unknown; hopeBand(hope: unknown): HopeBand }>("src/game/hope-band.ts", [
    "HOPE_BANDS",
    "hopeBand",
  ]);
export const lightModule = () =>
  mod<LightApi>("src/game/world-light.ts", ["worldLight", "lightSheet", "mixSheets"]);
export const lightValues = () =>
  mod<LightValues>("src/game/world-light-values.ts", ["WORLD_LIGHTS", "WARMTH_MAX"]);
export const formModule = () =>
  mod<FormApi>("src/game/world-light.ts", ["lightForm", "worldLight", "lightSheet"]);
export const insideValues = () =>
  mod<InsideValues>("src/game/world-light-values.ts", [
    "WORLD_LIGHTS",
    "INSIDE_LIGHTS",
    "INSIDE_LOW_DIM",
    "INSIDE_SCENES",
    "LIGHT_COLOURS",
  ]);
export const variantModule = () =>
  mod<{
    sceneVariant(svg: string, band: HopeBand): string;
    variantOf(file: string, band: HopeBand | undefined): "steady" | "bright" | undefined;
    HOPE_DETAIL_FILES: Iterable<string> | ReadonlyMap<string, unknown>;
  }>("src/game/scene-variant.ts", ["sceneVariant", "variantOf", "HOPE_DETAIL_FILES"]);

/** The sheet a band is drawn with, from the game's own functions and values. */
export async function sheetOf(band: HopeBand): Promise<Sheet> {
  const { worldLight, lightSheet } = await lightModule();
  return lightSheet(worldLight(band));
}
export const NONE: Sheet = { colour: 0, alpha: 0 };

export interface DrawnSheet {
  colour: number;
  alpha: number;
  w: number;
  h: number;
  x: number;
  y: number;
  blendMode: string;
}

/** Every white sprite under the node that would be painted: the light sheets. */
export function sheetsIn(node: any): DrawnSheet[] {
  const out: DrawnSheet[] = [];
  const walk = (n: any, alpha: number, shown: boolean): void => {
    if (n.destroyed) return;
    const a = alpha * n.alpha;
    const v = shown && n.visible;
    if (n instanceof Sprite && n.texture === Texture.WHITE && v && a > 0) {
      out.push({
        colour: n.tint,
        alpha: a,
        w: n.width || n.scale.x,
        h: n.height || n.scale.y,
        x: n.position.x,
        y: n.position.y,
        blendMode: n.blendMode,
      });
    }
    for (const c of n.children) walk(c, a, v);
  };
  walk(node, 1, true);
  return out;
}

/** A drawn sheet matches the expected one (colour per channel within one step). */
export function sameSheet(got: DrawnSheet | undefined, want: Sheet, what = ""): string {
  if (want.alpha === 0) return got === undefined ? "" : what + " a sheet is drawn, none expected";
  if (!got) return what + " no sheet is drawn";
  const channel = (c: number, s: number): number => (c >> s) & 255;
  if (Math.abs(got.alpha - want.alpha) > 0.005)
    return `${what} alpha ${got.alpha}, expected ${want.alpha}`;
  for (const s of [16, 8, 0])
    if (Math.abs(channel(got.colour, s) - channel(want.colour, s)) > 1)
      return `${what} colour ${got.colour.toString(16)}, expected ${want.colour.toString(16)}`;
  return "";
}
