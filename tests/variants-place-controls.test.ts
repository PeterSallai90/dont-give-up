import { describe, expect, it } from "vitest";
import { placeControls } from "../src/dev/variants-model";

const win = { w: 800, h: 360 };
const row = { w: 280, h: 44 };
const column = { w: 88, h: 148 };

describe("placeControls (#132 review round 3)", () => {
  it("keeps the top left corner when nothing is in the way", () => {
    expect(placeControls(win, [row, column], [])).toEqual({ x: 8, y: 8, size: 0 });
  });

  it("moves off an obstacle in the corner and covers none of the obstacles", () => {
    const hole = { x: 210, y: 2, w: 94, h: 53 };
    const p = placeControls(win, [row, column], [hole]);
    if (!p) throw new Error("no spot");
    const r = { x: p.x, y: p.y, w: row.w, h: row.h };
    const apart =
      r.x + r.w <= hole.x ||
      hole.x + hole.w <= r.x ||
      r.y + r.h <= hole.y ||
      hole.y + hole.h <= r.y;
    expect(apart).toBe(true);
  });

  it("falls back to the next size when the first fits nowhere", () => {
    const wall = { x: 100, y: 0, w: 560, h: 360 };
    const p = placeControls(win, [row, column], [wall]);
    if (!p) throw new Error("no spot");
    expect(p.size).toBe(1);
    expect(p.x + column.w).toBeLessThanOrEqual(100 - 2 + 0.001);
  });

  it("returns undefined when there is no spot at all", () => {
    expect(placeControls(win, [row, column], [{ x: 0, y: 0, w: 800, h: 360 }])).toBeUndefined();
  });

  it("stays inside the window with the inset", () => {
    const p = placeControls(win, [row], [{ x: 0, y: 0, w: 800, h: 300 }]);
    if (!p) throw new Error("no spot");
    expect(p.y + row.h).toBeLessThanOrEqual(360 - 8);
  });
});
