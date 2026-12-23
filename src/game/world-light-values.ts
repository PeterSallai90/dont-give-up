// The world light of each hope band (#76 AC 9): constants only, tuned by eye on the stills of
// tools/art/light-preview.ts; the owner approves them there
// (docs/art-style.md, World light). The light is five flat layers over the
// picture and the figures, in this order: a neutral grey veil of opacity 1 - saturation, a shade,
// fog, a warm colour and the black of less light (inside only). Every layer also takes contrast
// away.

import type { HopeBand } from "./hope-band";

export interface WorldLight {
  /** Opacity of the fog veil, 0 to 1. */
  readonly fog: number;
  /** 1 is the drawn picture; lower is greyer. Never above 1. */
  readonly saturation: number;
  /** Opacity of the shade veil, 0 to 1. */
  readonly darkness: number;
  /** Opacity of the warm colour, 0 to WARMTH_MAX. */
  readonly warmth: number;
  /** Less light: opacity of a black layer on top. Missing: 0. */
  readonly dim?: number;
}

export const WORLD_LIGHTS: Readonly<Record<HopeBand, WorldLight>> = {
  low: { fog: 0.14, saturation: 0.8, darkness: 0.22, warmth: 0 },
  steady: { fog: 0.08, saturation: 0.9, darkness: 0.1, warmth: 0.01 },
  bright: { fog: 0.02, saturation: 1, darkness: 0.02, warmth: 0.06 },
};

/** How much less light the low band has inside than the steady one. */
export const INSIDE_LOW_DIM = 0.2;

/**
 * The inside form. A room has no grey weather: its low light is the steady one with less light.
 * WORLD_LIGHTS is the outside form.
 */
export const INSIDE_LIGHTS: Readonly<Record<HopeBand, WorldLight>> = {
  ...WORLD_LIGHTS,
  low: { ...WORLD_LIGHTS.steady, dim: INSIDE_LOW_DIM },
};

/** The scene ids that show the inside of a house. */
export const INSIDE_SCENES: ReadonlySet<string> = new Set(["cabin", "cabin_loft"]);

export const WARMTH_MAX = 0.12;

/** The colours of the five layers. The veil of the saturation must stay a neutral grey. */
export const LIGHT_COLOURS = {
  grey: 0x808080,
  shade: 0x1d222b,
  fog: 0xc3ced9,
  warm: 0xf2b35d,
  dim: 0x000000,
} as const;
