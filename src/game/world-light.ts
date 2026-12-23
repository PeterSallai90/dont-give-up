// The world light as one flat sheet (#76). Flat colours laid over each other fold into one colour
// and one alpha with the same result, so the game draws one quad and needs nothing of its own on
// the GPU. Pure: no Pixi.

import type { HopeBand } from "./hope-band";
import {
  INSIDE_LIGHTS,
  INSIDE_SCENES,
  LIGHT_COLOURS,
  WORLD_LIGHTS,
  type WorldLight,
} from "./world-light-values";

export type { WorldLight };

export interface Sheet {
  readonly colour: number;
  /** 0: not drawn. */
  readonly alpha: number;
}

export const NO_SHEET: Sheet = { colour: 0, alpha: 0 };

/** Which light a picture gets: the outside one, or the one of a room. */
export type LightForm = "outside" | "inside";

export const lightForm = (sceneId: string): LightForm =>
  INSIDE_SCENES.has(sceneId) ? "inside" : "outside";

export const worldLight = (band: HopeBand, form: LightForm = "outside"): WorldLight =>
  (form === "inside" ? INSIDE_LIGHTS : WORLD_LIGHTS)[band];

const SHIFTS = [16, 8, 0] as const;
const channel = (colour: number, shift: number): number => (colour >> shift) & 255;

/** A sheet from its premultiplied channels. */
function sheet(add: readonly number[], alpha: number): Sheet {
  if (alpha <= 0) return NO_SHEET;
  const colour = SHIFTS.reduce<number>(
    (c, shift, i) => c | (Math.min(255, Math.round((add[i] ?? 0) / alpha)) << shift),
    0,
  );
  return { colour, alpha };
}

export function lightSheet(light: WorldLight): Sheet {
  const layers = [
    [LIGHT_COLOURS.grey, 1 - light.saturation],
    [LIGHT_COLOURS.shade, light.darkness],
    [LIGHT_COLOURS.fog, light.fog],
    [LIGHT_COLOURS.warm, light.warmth],
    [LIGHT_COLOURS.dim, light.dim ?? 0],
  ] as const;
  let keep = 1;
  let add: number[] = [0, 0, 0];
  for (const [colour, o] of layers) {
    keep *= 1 - o;
    add = SHIFTS.map((shift, i) => (add[i] ?? 0) * (1 - o) + channel(colour, shift) * o);
  }
  return sheet(add, 1 - keep);
}

/** The sheet at p (0 to 1) of a fade: a lit pixel is the linear mix of the two lit pixels. */
export function mixSheets(from: Sheet, to: Sheet, p: number): Sheet {
  const a = from.alpha * (1 - p);
  const b = to.alpha * p;
  return sheet(
    SHIFTS.map((shift) => channel(from.colour, shift) * a + channel(to.colour, shift) * b),
    a + b,
  );
}
