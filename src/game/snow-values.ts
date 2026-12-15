/**
 * The look numbers of the falling snow in the intro (#100, AC 5 and 6.4 to 6.5). Data only; the
 * flake model is in snow.ts and the drawing in src/render/snow-layer.ts. Owner: technical-artist.
 *
 * How the numbers read (CSS px of the screen, y down, time in ms or per second):
 * - Calm and light: few, small, half-see-through flakes that fall slowly and drift a little, so
 *   they never pull the eye from the beat picture or the story line.
 * - Beats 1 to 4 allow up to SNOW_MAX_FLAKES at once; beat 5 is sparser (SNOW_BEAT5_MAX). The
 *   limit eases from one to the other over the 4 to 5 dissolve (snowLimit in snow.ts).
 * - Each flake gets its size, alpha, fall speed and drift once, at random within the ranges
 *   below; a bigger flake is nearer, so the model may tie a bigger size to a faster fall.
 * - The field starts empty and fills from the top at SNOW_SPAWN_PER_S new flakes per second.
 *
 * Colour: frost #ECEFF1 from the bleak set (docs/art-style.md, BLEAK_SET in tools/art/palette.ts),
 * written as a literal because src never imports tools. Frost, not ash #D6DBDF, because the
 * flakes fall over fog and mist skies, where ash at alpha 0.7 would vanish; frost is the bleak
 * set's tone for snow highlights and pale light.
 */

/** Live flakes at most in beats 1 to 4. */
export const SNOW_MAX_FLAKES = 60;

/** Live flakes at most in beat 5, sparser than beats 1 to 4. */
export const SNOW_BEAT5_MAX = 24;

/** Flake diameter in CSS px. */
export const SNOW_MIN_SIZE_PX = 1.5;
export const SNOW_MAX_SIZE_PX = 4;

/** Flake opacity; the maximum stays below 1 so the picture always shows through. */
export const SNOW_ALPHA_MIN = 0.35;
export const SNOW_ALPHA_MAX = 0.7;

/** Fall speed in CSS px per second: about 11 to 23 s across a 640 px tall phone screen. */
export const SNOW_FALL_MIN_PX_S = 28;
export const SNOW_FALL_MAX_PX_S = 58;

/** Sideways drift in CSS px per second, either way (-max to +max). */
export const SNOW_DRIFT_MAX_PX_S = 12;

/** New flakes per second above the top edge while the count is below the limit. */
export const SNOW_SPAWN_PER_S = 8;

/** Bleak set frost #ECEFF1, as a Pixi tint. */
export const SNOW_COLOUR = 0xeceff1;

/** The fade-out of the whole field after a played intro ends (at most 500). */
export const SNOW_OUT_MS = 400;
