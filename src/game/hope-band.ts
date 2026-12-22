// The band of the story's `hope` (#76). The world light and sceneVariant both go by it. Not to
// be mixed up with src/story/bands.ts, the poor, fair and good of a minigame.

export type HopeBand = "low" | "steady" | "bright";

/** The limits of the bands, both ends included. */
export const HOPE_BANDS: Readonly<
  Record<HopeBand, { readonly min: number; readonly max: number }>
> = {
  low: { min: 0, max: 2 },
  steady: { min: 3, max: 5 },
  bright: { min: 6, max: 10 },
};

/** Anything that is not a number inside the limits is steady, with no error. */
export function hopeBand(hope: unknown): HopeBand {
  if (typeof hope === "number")
    for (const [band, { min, max }] of Object.entries(HOPE_BANDS))
      if (hope >= min && hope <= max) return band as HopeBand;
  return "steady";
}
