import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOOKS, lookGroupVisibility } from "../src/game/character-look";
import { FIGURE_BOXES } from "../src/game/figure-placement";
import { cropFigure } from "../src/game/figure-text";
import { figureLayer, lookOf, svgLayer } from "../src/minigames/round/layers";

const MIRA = readFileSync("src/assets/characters/mira.svg", "utf8");
const BOX = FIGURE_BOXES["mira"] as { x: number; y: number; w: number; h: number };
const ids = (svg: string): string[] => [...svg.matchAll(/\sid="([^"]+)"/gu)].map((m) => m[1] ?? "");

describe("#21 AC 11: Mira shows the look she is given", () => {
  it.each(LOOKS)("%s: her own groups and no other look", (look) => {
    const out = figureLayer(MIRA, look, BOX);
    const { show, hide } = lookGroupVisibility(ids(MIRA), look);
    expect(hide.length).toBeGreaterThan(0);
    for (const id of show) expect(ids(out)).toContain(id);
    for (const id of hide) expect(ids(out)).not.toContain(id);
    expect(out).toContain(`viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}"`);
  });
  it("lookOf takes the look from the params; a missing or unknown one is worn", () => {
    for (const look of LOOKS) expect(lookOf({ look })).toBe(look);
    expect(lookOf({})).toBe("worn");
    expect(lookOf({ look: "rich" })).toBe("worn");
    expect(lookOf({ look: 3 })).toBe("worn");
  });
});

describe("#21: one group of a drawing as its own picture", () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">' +
    '<g id="stove" data-box="0 0 1200 800"><rect id="a" width="9" height="9"/></g>' +
    '<g id="flame_low" data-box="660 640 220 90"><g><rect id="b" width="9" height="9"/></g></g>' +
    "</svg>";
  it("keeps that group only, cropped to its data-box", () => {
    const { text, box } = svgLayer(svg, "flame_low");
    expect(box).toEqual({ x: 660, y: 640, w: 220, h: 90 });
    expect(text).toContain('viewBox="660 640 220 90"');
    expect(ids(text)).toContain("flame_low");
    expect(ids(text)).toContain("b");
    expect(ids(text)).not.toContain("stove");
    expect(ids(text)).not.toContain("a");
    expect(text.trimEnd().endsWith("</svg>")).toBe(true);
  });
});

describe("#21: cropFigure moves to the logic layer", () => {
  it("is in src/game/figure-text.ts, which imports no Pixi", () => {
    const out = cropFigure(
      '<svg viewBox="0 0 9 9"><g/></svg>',
      { x: 1, y: 2, w: 3, h: 4 },
      {
        w: 6,
        h: 8,
      },
    );
    expect(out).toContain('viewBox="1 2 3 4" width="6" height="8"');
    expect(readFileSync("src/game/figure-text.ts", "utf8")).not.toMatch(/pixi\.js/u);
  });
});

describe("#21 AC 11 and 14: the round code keeps to its layer", () => {
  const PURE = [
    "src/minigames/fire/values.ts",
    "src/minigames/fire/blow.ts",
    "src/minigames/fire/flame.ts",
    "src/minigames/fire/round.ts",
    "src/minigames/round/round-clock.ts",
    "src/minigames/round/layout.ts",
    "src/minigames/round/random.ts",
  ];
  const SHARED = [
    "src/minigames/round/press-input.ts",
    "src/minigames/round/round-frame.ts",
    "src/minigames/round/layers.ts",
    "src/minigames/lazy.ts",
  ];
  const code = (f: string): string =>
    readFileSync(f, "utf8")
      .replace(/\/\*[\s\S]*?\*\//gu, "")
      .replace(/(^|[^:])\/\/.*$/gmu, "$1");

  it("no module reads the story or works out a look of its own", () => {
    for (const f of [...PURE, ...SHARED]) {
      expect(existsSync(f), f).toBe(true);
      expect(code(f), f).not.toMatch(/story\/runner|characterLook|from\s+["']inkjs/u);
      expect(code(f), f).not.toMatch(/from\s+["']pixi\.js["']/u);
    }
  });
  it("the rules use no DOM, timer, wall clock or unseeded random number", () => {
    for (const f of PURE) {
      expect(code(f), f).not.toMatch(/\b(?:document|window|localStorage)\s*[.[]/u);
      expect(code(f), f).not.toMatch(/\b(?:setTimeout|setInterval|requestAnimationFrame)\b/u);
      expect(code(f), f).not.toMatch(/Math\.random|Date\.now|performance\./u);
    }
  });
});
