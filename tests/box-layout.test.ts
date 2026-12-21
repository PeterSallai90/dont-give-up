import { describe, expect, it } from "vitest";
import { SIDEWAYS, choiceGrid, choiceLayout, isSideways } from "../src/game/box-layout";

// #139 AC 3, 4, 7, 9: the one constant of the sideways layout and the grid rule. The width is 560
// or 640 (AC 7, decided by the first run at 568 x 320), so every test follows SIDEWAYS.minWidth.
const min = SIDEWAYS.minWidth;

describe("#139 AC 7: the sideways threshold is one constant", () => {
  it("the height limit is 480 px", () => {
    expect(SIDEWAYS.maxHeight).toBe(480);
  });
  it("the width limit is 560 or 640 px (AC 7), nothing else", () => {
    expect([560, 640]).toContain(min);
  });
  it("at the width constant the window is sideways, one pixel under it is not", () => {
    expect(isSideways({ w: min, h: 360 })).toBe(true);
    expect(isSideways({ w: min - 1, h: 360 })).toBe(false);
  });
  it("at 480 px high the window is sideways, at 481 it is not", () => {
    expect(isSideways({ w: 800, h: 480 })).toBe(true);
    expect(isSideways({ w: 800, h: 481 })).toBe(false);
  });
  it("both limits at once: the corner and each step outside it", () => {
    expect(isSideways({ w: min, h: 480 })).toBe(true);
    expect(isSideways({ w: min - 1, h: 480 })).toBe(false);
    expect(isSideways({ w: min, h: 481 })).toBe(false);
  });
  it("the five hard windows are sideways", () => {
    for (const [w, h] of [
      [640, 360],
      [667, 375],
      [800, 300],
      [800, 360],
      [844, 390],
    ] as const)
      expect(isSideways({ w, h }), w + "x" + h).toBe(true);
  });
  it("568 x 320 follows the constant: sideways exactly when the constant is 560", () => {
    expect(isSideways({ w: 568, h: 320 })).toBe(min <= 568);
  });
  it("zoomed 640 x 360 (320 x 180) is the stacked fallback", () => {
    expect(isSideways({ w: 320, h: 180 })).toBe(false);
  });
});

describe("#139 AC 9: upright phones and large windows keep today's layout", () => {
  it("360 x 640, 360 x 800 and 1280 x 720 and up are not sideways", () => {
    for (const [w, h] of [
      [360, 640],
      [360, 800],
      [1280, 720],
      [1600, 720],
      [1920, 1080],
    ] as const)
      expect(isSideways({ w, h }), w + "x" + h).toBe(false);
  });
  it("a desktop window shorter than 480 px matches the rule, as the intro does", () => {
    expect(isSideways({ w: 1280, h: 400 })).toBe(true);
  });
  it("a window that is higher than wide is not sideways, however small", () => {
    expect(isSideways({ w: min, h: min + 1 })).toBe(false);
  });
});

describe("#139 AC 3: choices side by side in equal cells", () => {
  it("1 option takes the full width, 2 in 2 columns, 3 in 3, 4 as 2 x 2, 5 as 3 + 2", () => {
    expect(choiceGrid(1)).toEqual({ columns: 1, rows: 1 });
    expect(choiceGrid(2)).toEqual({ columns: 2, rows: 1 });
    expect(choiceGrid(3)).toEqual({ columns: 3, rows: 1 });
    expect(choiceGrid(4)).toEqual({ columns: 2, rows: 2 });
    expect(choiceGrid(5)).toEqual({ columns: 3, rows: 2 });
  });
  it("options go row by row, left to right; the last row of 5 has an empty third cell", () => {
    const { columns, rows } = choiceGrid(5);
    const cells = Array.from({ length: 5 }, (_, i) => [Math.floor(i / columns), i % columns]);
    expect(cells).toEqual([
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
    ]);
    expect(columns * rows - 5).toBe(1);
  });
  it("every grid has the same cell size for all its options: a rectangle, no spans", () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const g = choiceGrid(n);
      expect(g.rows).toBe(Math.ceil(n / g.columns));
    }
  });
  it("one count never changes the grid of another (a pure function of the count)", () => {
    expect(choiceGrid(5)).toEqual(choiceGrid(5));
    expect(choiceGrid(2)).not.toEqual(choiceGrid(3));
  });
});

describe("#139 AC 4: one long label stacks the whole menu", () => {
  it("every label at most two lines: side by side with the grid of the count", () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const lines = Array.from({ length: n }, (_, i) => 1 + (i % 2));
      expect(choiceLayout(lines)).toEqual({ mode: "side", columns: choiceGrid(n).columns });
    }
  });
  it("exactly two lines still fits, three lines in one label stack all of them", () => {
    expect(choiceLayout([2, 2])).toEqual({ mode: "side", columns: 2 });
    expect(choiceLayout([1, 3])).toEqual({ mode: "stacked", columns: 1 });
  });
  it("the 3 + 2 case: the one long label is the fifth, the last of the second row", () => {
    expect(choiceLayout([1, 1, 1, 1, 3])).toEqual({ mode: "stacked", columns: 1 });
    expect(choiceLayout([2, 2, 2, 2, 2])).toEqual({ mode: "side", columns: 3 });
  });
  it("no options and more than five options stack", () => {
    expect(choiceLayout([])).toEqual({ mode: "stacked", columns: 1 });
    expect(choiceLayout([1, 1, 1, 1, 1, 1])).toEqual({ mode: "stacked", columns: 1 });
  });
});
