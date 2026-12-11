import type { Language } from "../i18n";

/** Reading time per beat in ms, counted from the moment the line is fully visible (AC 2). */
export const READING_MS: Readonly<Record<Language, readonly number[]>> = {
  en: [8000, 8000, 7000, 9500, 9000],
  hu: [8000, 8500, 7000, 9500, 8500],
};

/**
 * Transitions in ms: the opening fade of the backdrop and into beats 2 to 5. Picture 5 has no fade
 * out here: it stays after the intro (D44) and leaves with STILL_LEAVE_MS.
 */
export const TRANSITION_MS = {
  opening: 500,
  to2: 300,
  to3: 900,
  to4: 400,
  to5: 800,
} as const;

/** Picture 5 fades out over this long once P0-1 is answered (D44). */
export const STILL_LEAVE_MS = 500;

/** A still that is ready while its beat is on fades in over this long (AC 8). */
export const LATE_STILL_MS = 300;
/** One tick never counts more than this: a sleep or a long hitch must not skip a line. */
export const MAX_TICK_MS = 250;
/** Input this close to the moment the line is fully visible is ignored (a double tap). */
export const INTRO_GUARD_MS = 250;

/** The longest a run with no input, no pause and no reduced motion can take; at most 45000. */
export function introTotalMs(lang: Language): number {
  const reading = READING_MS[lang].reduce((a, b) => a + b, 0);
  return reading + Object.values(TRANSITION_MS).reduce((a, b) => a + b, 0);
}
