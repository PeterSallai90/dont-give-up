import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buttonTextContrast,
  contrastOnWhite,
  faceVerdict,
  ringEdgeContrast,
  visibleShare,
} from "../src/dev/variants-model";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

// #132 code review round 1: the numbers say what they count (written by the developer).
const win = { x: 0, y: 0, w: 800, h: 300 };
const none = { x: 0, y: 0, w: 0, h: 0 };

describe("visibleShare: only what is on the screen and not under the box", () => {
  it("an object inside the window and clear of the box is 100 %", () => {
    expect(
      visibleShare({ x: 10, y: 10, w: 100, h: 50 }, win, { x: 0, y: 200, w: 800, h: 100 }),
    ).toBe(1);
  });
  it("the part outside the window does not count: half off screen shows 50 %", () => {
    expect(visibleShare({ x: 700, y: 10, w: 200, h: 50 }, win, none)).toBe(0.5);
  });
  it("the part under the box does not count", () => {
    const s = visibleShare({ x: 0, y: 150, w: 100, h: 100 }, win, { x: 0, y: 200, w: 800, h: 100 });
    expect(s).toBe(0.5);
  });
  it("off screen and under the box together, with the whole object as the denominator", () => {
    // object y 250 to 350: 250 to 300 on screen; the box covers 280 to 300, so 30 of 100 remain
    const s = visibleShare({ x: 0, y: 250, w: 100, h: 100 }, win, { x: 0, y: 280, w: 800, h: 20 });
    expect(s).toBeCloseTo(0.3, 10);
  });
  it("an object wholly off screen or wholly under the box is 0 %", () => {
    expect(visibleShare({ x: 0, y: 400, w: 10, h: 10 }, win, none)).toBe(0);
    expect(
      visibleShare({ x: 0, y: 220, w: 10, h: 10 }, win, { x: 0, y: 200, w: 800, h: 100 }),
    ).toBe(0);
  });
  it("an empty object is 0 %", () => {
    expect(visibleShare({ x: 1, y: 1, w: 0, h: 5 }, win, none)).toBe(0);
  });
});

describe("faceVerdict: the face aim belongs to the arrival scene only", () => {
  it("the arrival scene passes at 0 % and fails above", () => {
    expect(faceVerdict("arrival", 0)).toBe(true);
    expect(faceVerdict("arrival", 0.18)).toBe(false);
  });
  it("every other scene has no verdict, whatever is covered", () => {
    for (const id of ["menu2", "menu5", "loft", "cart", "huddle_night"] as const) {
      expect(faceVerdict(id, 0)).toBeUndefined();
      expect(faceVerdict(id, 0.62)).toBeUndefined();
    }
  });
});

describe("contrast of the frame, the button text and the focus ring", () => {
  it("the ring has its own dark edge (about 5.5 : 1), a button keeps its opaque fill", () => {
    expect(ringEdgeContrast()).toBeGreaterThan(5);
    expect(ringEdgeContrast()).toBeLessThan(6);
    expect(buttonTextContrast()).toBeGreaterThan(8);
  });
  it("the ring against the box over white gets weaker as the box turns see-through", () => {
    const at = [100, 90, 80, 75].map((b) => contrastOnWhite(b, "ring"));
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeLessThan(at[i - 1] as number);
  });
});

describe("the words of the page", () => {
  const E = en as Record<string, string>;
  const H = hu as Record<string, string>;
  it("heights and areas have their own words in both languages", () => {
    expect(E["dev.variants.of.height"]).toContain("height");
    expect(E["dev.variants.of.area"]).toContain("area");
    expect(H["dev.variants.of.height"]).toContain("magasságából");
    expect(H["dev.variants.of.area"]).toContain("területéből");
    expect(E["dev.variants.of.screen"]).toBeUndefined();
  });
  it("limits say at most or at least, with the number filled in", () => {
    expect(E["dev.variants.limit.most"]).toContain("{n}");
    expect(H["dev.variants.limit.least"]).toContain("{n}");
  });
  it("one failing aim has its own singular line", () => {
    expect(E["dev.variants.somenot.one"]).toMatch(/^1 aim /u);
    expect(H["dev.variants.somenot.one"]).toMatch(/^1 /u);
  });
  it("Hungarian uses one word for choices and the lodge is a vadászlak", () => {
    const all = Object.entries(H)
      .filter(([k]) => k.startsWith("dev.variants."))
      .map(([, v]) => v)
      .join("\n");
    expect(all).not.toMatch(/válaszos|kunyhó|Kunyhó|sztori/u);
    expect(all).toContain("vadászlak");
  });
});

describe("the page measures once per combination", () => {
  const src = readFileSync(resolve(__dirname, "../src/dev/variants.ts"), "utf8");
  it("the numbers are cached per window size, language and the three geometry switches", () => {
    expect(src).toMatch(/const done = new Map<string, LangRaw>\(\)/u);
    expect(src).toMatch(
      /window\.innerWidth, window\.innerHeight, v\.box, v\.button, v\.choices, lang/u,
    );
  });
  it("the background is not in the cache key (it moves no line)", () => {
    expect(src).not.toMatch(/v\.box, v\.button, v\.bg/u);
  });
  it("measuring runs in slices and in a hidden second box", () => {
    expect(src).toContain("await later()");
    expect(src).toContain("lab-measure");
  });
  it("no variants-css rule gives the stacked choices an 8 px gap", () => {
    const css = readFileSync(resolve(__dirname, "../src/dev/variants.css"), "utf8");
    expect(css).not.toMatch(/story-screen__choices\s*\{\s*gap:\s*8px/u);
  });
});
