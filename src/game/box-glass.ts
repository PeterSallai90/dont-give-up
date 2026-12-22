// The see-through rule of the story box (#150, D61, D65): the box is 50 % where it covers a face on
// a phone held sideways, else 90 %. Pure and in one place: the story screen, the tools and the
// tests all read this file.
import { isSideways } from "./box-layout";
import { faceCover, type Rect } from "./face-cover";
import type { FigureSpec } from "./figure-plan";

/** The box goes to 50 % when it covers at least this share of one face (the mouth is reached). */
export const GLASS_FROM = 0.2;

/** One row per story scene, only where the rule is not right for a picture. */
export type GlassOverride = { line?: "solid" | "glass"; menu?: "solid" | "glass" };
export const GLASS_OVERRIDES: Partial<Record<string, GlassOverride>> = {};

/**
 * Whether the box of this story screen is see-through: a sideways phone and a cast only; then a
 * row of the overrides wins (solid or glass, any other word is ignored), else the box covers at
 * least GLASS_FROM of one face (Mira, Lili, Dani or Patch). The decision reads the real box
 * rectangle and the planned figures.
 */
export function wantsGlass(
  a: {
    scene: string;
    figures: readonly FigureSpec[];
    kind: "line" | "menu";
    view: { w: number; h: number };
    box: Rect;
  },
  overrides: Partial<Record<string, GlassOverride>> = GLASS_OVERRIDES,
): boolean {
  if (!isSideways(a.view) || a.figures.length === 0) return false;
  const row = Object.hasOwn(overrides, a.scene) ? overrides[a.scene] : undefined;
  const forced = row?.[a.kind];
  if (forced === "glass") return true;
  if (forced === "solid") return false;
  return faceCover(a).some((c) => c.share >= GLASS_FROM);
}
