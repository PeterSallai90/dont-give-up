// The character look (#74): which of the three looks (gaunt, worn, mended) a character shows.
// Pure logic: data in, data out. A caller passes warmth, hope and trust in and shows the look it
// gets back. A minigame round (#21) reads no story variable: the glue passes it the held cast look
// in params.look. Nothing is stored.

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

/**
 * The file with one look shown: display="none" is set on the variants of the other two looks and
 * removed from the chosen look's variants. No other element changes; applying it twice gives the
 * same text. Used by the figure raster (#107) and by tools/art.
 */
export function applyLook(svg: string, look: Look): string {
  const ids = [...svg.matchAll(/<g\b[^>]*\bid\s*=\s*"([^"]*)"/gu)].map((m) => m[1] as string);
  const hidden = new Set(lookGroupVisibility(ids, look).hide);
  return svg.replace(/<g\b[^>]*>/g, (tag) => {
    const m = /\bid\s*=\s*"([^"]*)"/u.exec(tag);
    if (!m || !LOOK_ID.test(m[1] as string)) return tag;
    const bare = tag.replace(/\s+display\s*=\s*"none"/u, "");
    if (!hidden.has(m[1] as string)) return bare;
    return bare.replace(m[0], `${m[0]} display="none"`);
  });
}

const HIDDEN_LOOK =
  /<g\b(?=[^>]*\bid\s*=\s*"look_(?:gaunt|worn|mended)_)(?=[^>]*\bdisplay\s*=\s*"none")[^>]*>/u;
const G_TAG = /<(\/?)g\b[^>]*>/gu;

/**
 * Takes the look groups that applyLook hid out of the text, with everything inside them. The
 * picture is the same; the browser has less to read and nothing to skip.
 */
export function dropHiddenLooks(svg: string): string {
  let out = svg;
  for (;;) {
    const open = HIDDEN_LOOK.exec(out);
    if (!open) return out;
    const start = open.index;
    if (open[0].endsWith("/>")) {
      out = out.slice(0, start) + out.slice(start + open[0].length);
      continue;
    }
    let depth = 1;
    let end = -1;
    G_TAG.lastIndex = start + open[0].length;
    for (let m = G_TAG.exec(out); m; m = G_TAG.exec(out)) {
      if (m[1]) depth--;
      else if (!m[0].endsWith("/>")) depth++;
      if (depth === 0) {
        end = m.index + m[0].length;
        break;
      }
    }
    if (end < 0) return out;
    out = out.slice(0, start) + out.slice(end);
  }
}
