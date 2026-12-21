// The sideways-phone layout of the story box (#139, D61): the one threshold and the grid rule of
// the choices. Pure: no DOM, so it runs in Node. The CSS cannot read these numbers; a test binds
// the media query in src/ui/theme.css to SIDEWAYS (tests/story-box-css.test.ts).

/**
 * A phone held sideways: landscape, at most maxHeight px high and at least minWidth px wide.
 * Narrower windows keep the stacked box of the upright phone (docs/art-style.md says why).
 */
export const SIDEWAYS = { minWidth: 640, maxHeight: 480 } as const;

/** Whether a window (visible viewport, css px) gets the low box with the choices side by side. */
export const isSideways = (view: { w: number; h: number }): boolean =>
  view.w >= SIDEWAYS.minWidth && view.h <= SIDEWAYS.maxHeight;

/** The grid of the side-by-side menu: 2 in 2, 3 in 3, 4 as 2 x 2, 5 as 3 + 2 (equal cells). */
export function choiceGrid(count: number): { columns: number; rows: number } {
  const columns = count <= 1 ? 1 : count === 2 || count === 4 ? 2 : 3;
  return { columns, rows: Math.ceil(Math.max(count, 1) / columns) };
}

/** Side by side when there are 1 to 5 options and every label has at most 2 lines; else stacked. */
export function choiceLayout(lineCounts: readonly number[]): {
  mode: "side" | "stacked";
  columns: number;
} {
  const n = lineCounts.length;
  if (n < 1 || n > 5 || lineCounts.some((l) => l > 2)) return { mode: "stacked", columns: 1 };
  return { mode: "side", columns: choiceGrid(n).columns };
}
