// The world light of each hope band (#76 AC 9): constants only, tuned by eye on the stills of
// tools/art/light-preview.ts; the owner approves them there (docs/art-style.md, World light). The light is four flat layers over the
// picture and the figures, in this order: a neutral grey veil of opacity 1 - saturation, a shade,
// fog and a warm colour. Every layer also takes contrast away.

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
}

export const WORLD_LIGHTS: Readonly<Record<HopeBand, WorldLight>> = {
  low: { fog: 0.14, saturation: 0.8, darkness: 0.22, warmth: 0 },
  steady: { fog: 0.08, saturation: 0.9, darkness: 0.1, warmth: 0.01 },
  bright: { fog: 0.02, saturation: 1, darkness: 0.02, warmth: 0.06 },
};

export const WARMTH_MAX = 0.12;

/** The colours of the four layers. The veil of the saturation must stay a neutral grey. */
export const LIGHT_COLOURS = {
  grey: 0x808080,
  shade: 0x1d222b,
  fog: 0xc3ced9,
  warm: 0xf2b35d,
} as const;
