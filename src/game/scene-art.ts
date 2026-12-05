import type { Language, StringKey } from "../i18n";

/** The scene board: 1600 x 1200, a 540 x 720 core in the middle, the focus is its upper two thirds. */
export const SCENE_BOARD = { w: 1600, h: 1200 } as const;
/**
 * The load options for a scene SVG. The SVGs have only a viewBox, so without width and height Pixi
 * rasterises them far too small; they are loaded at board size times the wanted resolution.
 */
export function sceneLoadData(resolution: number): {
  resolution: number;
  width: number;
  height: number;
} {
  return { resolution, width: SCENE_BOARD.w, height: SCENE_BOARD.h };
}
export const SCENE_CORE = { x: 530, y: 240, w: 540, h: 720 } as const;
export const SCENE_FOCUS = { x: 530, y: 240, w: 540, h: 480 } as const;
export const DEFAULT_SCENE = "default";
export const FLAT_SCENE_COLOUR = 0x1b1430;
export const SCENE_FADE_MS = 400;

export function sceneFadeMs(reducedMotion: boolean): number {
  return reducedMotion ? 0 : SCENE_FADE_MS;
}

const ID = /^[a-z0-9_]+$/u;

/**
 * The files to try, in order. File names are only ever matched against the known set, never built
 * into a URL from a tag. An empty list means the flat colour.
 */
export function sceneCandidates(
  id: string | undefined,
  lang: Language,
  files: ReadonlySet<string>,
): { id: string; file: string }[] {
  const out: { id: string; file: string }[] = [];
  if (id !== undefined && id !== DEFAULT_SCENE && ID.test(id)) {
    const own = [`${id}.${lang}.svg`, `${id}.svg`].find((f) => files.has(f));
    if (own !== undefined) out.push({ id, file: own });
  }
  if (files.has("default.svg")) out.push({ id: DEFAULT_SCENE, file: "default.svg" });
  return out;
}

const ALT: Record<string, StringKey> = {
  cabin: "scene.cabin.alt",
  cabin_loft: "scene.cabin_loft.alt",
  cart_camp: "scene.cart_camp.alt",
  default: "scene.default.alt",
  manor_gate: "scene.manor_gate.alt",
  wood_clearing: "scene.wood_clearing.alt",
  wood_path: "scene.wood_path.alt",
  wood_road: "scene.wood_road.alt",
};

/** The label key of the picture really shown; unknown, failed or flat gives the default label. */
export function sceneAltKey(shown: string): StringKey {
  return Object.hasOwn(ALT, shown) ? (ALT[shown] ?? "scene.default.alt") : "scene.default.alt";
}
