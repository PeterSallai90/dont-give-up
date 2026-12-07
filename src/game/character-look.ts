// The character look (#74): which of the three looks (gaunt, worn, mended) a character shows.
// Pure logic: data in, data out. The caller (the round start, #21) reads warmth, hope and trust
// through the story runner and applies lookGroupVisibility to the loaded picture. Nothing is stored.

export const LOOKS = Object.freeze(["gaunt", "worn", "mended"] as const);
export type Look = (typeof LOOKS)[number];

/** The single source of the Rule: a score up to gauntMax is gaunt, from mendedMin is mended. */
export const LOOK_THRESHOLDS = Object.freeze({ gauntMax: 7, mendedMin: 14 } as const);

/** Fallback for an invalid value; pinned by a test to the ink VAR initial values. */
export const LOOK_START = Object.freeze({ warmth: 3, hope: 2, trust: 5 } as const);

const MAX_VALUE = 10;

function clean(value: unknown, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.min(MAX_VALUE, Math.max(0, Math.round(value)));
}

/** warmth + hope + trust, each rounded and clamped to 0 to 10: 0 to 30. Never throws. */
export function lookScore(warmth: unknown, hope: unknown, trust: unknown): number {
  return (
    clean(warmth, LOOK_START.warmth) + clean(hope, LOOK_START.hope) + clean(trust, LOOK_START.trust)
  );
}

export function characterLook(warmth: unknown, hope: unknown, trust: unknown): Look {
  const score = lookScore(warmth, hope, trust);
  if (score <= LOOK_THRESHOLDS.gauntMax) return "gaunt";
  if (score >= LOOK_THRESHOLDS.mendedMin) return "mended";
  return "worn";
}

const LOOK_ID = /^look_(gaunt|worn|mended)_/u;

/** Which look groups to show and which to hide; ids that are not look groups are in neither list. */
export function lookGroupVisibility(
  ids: readonly string[],
  look: Look,
): { show: string[]; hide: string[] } {
  const show: string[] = [];
  const hide: string[] = [];
  for (const id of ids) {
    const m = LOOK_ID.exec(id);
    if (!m) continue;
    (m[1] === look ? show : hide).push(id);
  }
  return { show, hide };
}
