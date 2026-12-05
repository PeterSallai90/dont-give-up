import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SCENE_BOARD, SCENE_CORE, SCENE_FOCUS } from "../src/game/scene-art";
import { coverFit, focusBottom, textBoxBudget } from "../src/game/scene-fit";

// #18 AC 13: the cover fit of the 1600 x 1200 board and the text-box budget. Pure numbers.

describe("the board constants", () => {
  it("are the BA decision: 1600 x 1200, core 540 x 720 centred, focus the upper two thirds", () => {
    expect(SCENE_BOARD).toEqual({ w: 1600, h: 1200 });
    expect(SCENE_CORE).toEqual({ x: 530, y: 240, w: 540, h: 720 });
    expect(SCENE_FOCUS).toEqual({ x: 530, y: 240, w: 540, h: 480 });
  });
});

const CASES = [
  {
    name: "9:16",
    w: 360,
    h: 640,
    scale: 0.5333,
    vx: 462.5,
    vy: 0,
    vw: 675,
    vh: 1200,
    fb: 384,
    budget: 256,
  },
  {
    name: "9:20",
    w: 360,
    h: 800,
    scale: 0.6667,
    vx: 530,
    vy: 0,
    vw: 540,
    vh: 1200,
    fb: 480,
    budget: 320,
  },
  {
    name: "16:9",
    w: 1280,
    h: 720,
    scale: 0.8,
    vx: 0,
    vy: 150,
    vw: 1600,
    vh: 900,
    fb: 456,
    budget: 264,
  },
  {
    name: "20:9",
    w: 1600,
    h: 720,
    scale: 1,
    vx: 0,
    vy: 240,
    vw: 1600,
    vh: 720,
    fb: 480,
    budget: 240,
  },
];

describe("AC 13: cover fit, centred", () => {
  for (const c of CASES) {
    it(`${c.name} (${c.w}x${c.h}): scale, visible board rectangle, focus bottom, budget`, () => {
      const f = coverFit(c.w, c.h);
      expect(f.scale).toBeCloseTo(c.scale, 3);
      expect(f.visible.x).toBeCloseTo(c.vx, 1);
      expect(f.visible.y).toBeCloseTo(c.vy, 1);
      expect(f.visible.w).toBeCloseTo(c.vw, 1);
      expect(f.visible.h).toBeCloseTo(c.vh, 1);
      expect(f.x).toBeCloseTo((c.w - 1600 * f.scale) / 2, 3);
      expect(f.y).toBeCloseTo((c.h - 1200 * f.scale) / 2, 3);
      expect(focusBottom(c.w, c.h)).toBeCloseTo(c.fb, 1);
      expect(textBoxBudget(c.w, c.h)).toBeCloseTo(c.budget, 1);
    });
    it(`${c.name}: the visible rectangle contains the whole focus`, () => {
      const v = coverFit(c.w, c.h).visible;
      expect(v.x).toBeLessThanOrEqual(SCENE_FOCUS.x + 0.001);
      expect(v.y).toBeLessThanOrEqual(SCENE_FOCUS.y + 0.001);
      expect(v.x + v.w).toBeGreaterThanOrEqual(SCENE_FOCUS.x + SCENE_FOCUS.w - 0.001);
      expect(v.y + v.h).toBeGreaterThanOrEqual(SCENE_FOCUS.y + SCENE_FOCUS.h - 0.001);
    });
  }

  it("a portrait narrower than 9:20 crops the core's sides (known limit pinned)", () => {
    expect(coverFit(360, 800).visible.w).toBeCloseTo(540, 1);
    expect(coverFit(360, 840).visible.w).toBeLessThan(540);
  });
});

describe("AC 13: the text box at 360 x 640 stays under the budget with the longest Hungarian line", () => {
  const hu = readFileSync(fileURLToPath(new URL("../story/hu/main.ink", import.meta.url)), "utf8");
  const longest = Math.max(
    ...hu
      .split("\n")
      .map((l) => l.replace(/\s*#.*$/u, "").trim())
      .filter((l) => l && !/^(===|=|~|VAR|CONST|INCLUDE|->|\+|\*|-|\{|EXTERNAL|\/\/)/u.test(l))
      .map((l) => [...l].length),
  );
  // theme.css: font 16 px, line height 1.5, box padding 18 / 16, border 4, gap 16, Continue 44,
  // outer padding 8; 0.6 em per character.
  function boxEstimate(chars: number, viewW: number): number {
    const content = viewW - 2 * 8 - 2 * 4 - 2 * 16;
    const perLine = Math.floor(content / (16 * 0.6));
    const lines = Math.ceil(chars / perLine);
    return lines * 24 + 16 + 44 + 2 * 18 + 2 * 4 + 8;
  }
  it("the longest HU line is found and the estimate fits", () => {
    expect(longest).toBeGreaterThan(100);
    expect(boxEstimate(longest, 360)).toBeLessThanOrEqual(textBoxBudget(360, 640));
  });
});
