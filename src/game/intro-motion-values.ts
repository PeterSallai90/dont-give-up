/**
 * The motion numbers of the intro pictures (#19, "Motion intent" in the issue). Data only; the
 * maths is in intro-motion.ts. Owner: technical-artist.
 *
 * How the numbers read, in board units (1600 x 1200, x to the right, y down):
 * - A move starts off the frame approved in #66, eases onto it within `ms` and then rests there. It
 *   eases in and out: the part still to go is k = (1 + cos(pi * t / ms)) / 2, 1 at the start, 0 at
 *   the end.
 * - `zoom` is the scale at the start, about the board point (cx, cy), which stays where it is on
 *   the screen: the scale at t is cover scale * (1 + (zoom - 1) * k).
 * - `slackX` and `slackY` move the window, not the picture: -1 starts at the left or top edge of
 *   the board, 1 at the right or bottom edge, as a share of the free room beside the rest frame,
 *   times k.
 *   A window that shows the whole width or height has no room there, so nothing moves on that axis.
 * - `shake` is up and down only: amp * (1 - t / ms)^2 * sin(2 * pi * hz * t / 1000).
 * - Backdrop and still always take the same view (ADR 0007 point 6).
 */
export interface BeatMotion {
  /** The move is over by then, at most 5000. */
  readonly ms: number;
  readonly zoom: number;
  readonly cx: number;
  readonly cy: number;
  readonly slackX: number;
  readonly slackY: number;
  readonly shake?: { readonly ms: number; readonly amp: number; readonly hz: number };
}

/** The approved frame, no move. */
const STILL: BeatMotion = { ms: 1, zoom: 1, cx: 800, cy: 600, slackX: 0, slackY: 0 };

export const BEAT_MOTION: Readonly<Record<1 | 2 | 3 | 4 | 5, BeatMotion>> = {
  // An ordinary ride: landscape comes down from the treetops, portrait drifts the way the cart
  // goes.
  1: { ms: 4500, zoom: 1, cx: 800, cy: 600, slackX: -0.15, slackY: -0.4 },
  // The jolt at the front wheel. The small zoom gives the shake room where the window has none.
  2: {
    ms: 600,
    zoom: 1.025,
    cx: 800,
    cy: 700,
    slackX: 0,
    slackY: 0,
    shake: { ms: 400, amp: 12, hz: 7.5 },
  },
  // Everything stops.
  3: STILL,
  // A very slow widening centred on the cart and the family; it never follows the rider.
  4: { ms: 5000, zoom: 1.04, cx: 800, cy: 740, slackX: 0, slackY: 0 },
  // Rests on the plain cart_camp frame, so the hand-over to the story has no jump.
  5: STILL,
};

/**
 * The one white at the end of beat 2, in the light snow tone of the stills: in, hold, out, 0.9 s.
 */
export const WHITE = { colour: 0xeceff1, inMs: 150, holdMs: 200, outMs: 550 } as const;
