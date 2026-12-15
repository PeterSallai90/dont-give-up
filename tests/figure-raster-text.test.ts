import { describe, expect, it } from "vitest";
import { applyLook, dropHiddenLooks } from "../src/game/character-look";
import { cropFigure, figureResolution } from "../src/render/figure-raster";

// #107: the text work of the figure raster (src/render/figure-raster.ts) that needs no browser.

const SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">',
  '  <g id="body">',
  '    <g id="look_worn_body"><path d="M0 0"/></g>',
  '    <g id="look_gaunt_body" display="none">',
  '      <g id="inner"><path d="M1 1"/></g><path d="M2 2"/>',
  "    </g>",
  '    <g id="look_mended_body" display="none"><path d="M3 3"/></g>',
  "  </g>",
  "</svg>",
].join("\n");

describe("dropHiddenLooks", () => {
  it("removes the hidden look groups with what is inside them, nested groups too", () => {
    const out = dropHiddenLooks(applyLook(SVG, "worn"));
    expect(out).toContain('id="look_worn_body"');
    expect(out).not.toContain("look_gaunt_body");
    expect(out).not.toContain("look_mended_body");
    expect(out).not.toContain('id="inner"');
    expect(out).not.toContain("M1 1");
    expect(out).toContain('<g id="body">');
    expect(out.match(/<g\b/g)?.length).toBe(out.match(/<\/g>/g)?.length);
  });

  it("keeps the look that is shown, whichever it is", () => {
    for (const look of ["gaunt", "worn", "mended"] as const) {
      const out = dropHiddenLooks(applyLook(SVG, look));
      expect(out).toContain(`id="look_${look}_body"`);
      expect(out.match(/id="look_/g)).toHaveLength(1);
    }
  });

  it("changes nothing in a file without hidden looks", () => {
    expect(dropHiddenLooks('<svg><g id="a"><path/></g></svg>')).toBe(
      '<svg><g id="a"><path/></g></svg>',
    );
  });
});

describe("cropFigure and figureResolution", () => {
  it("sets the view box to the figure box and the size to the pixels", () => {
    const out = cropFigure(SVG, { x: 675, y: 339, w: 236, h: 467 }, { w: 118, h: 234 });
    expect(out).toContain('viewBox="675 339 236 467" width="118" height="234"');
    expect(out.match(/<svg\b/g)).toHaveLength(1);
  });

  it("is a quarter step, at least a quarter and at most 2", () => {
    expect(figureResolution(360, 640, 2, 0.85)).toBe(1);
    expect(figureResolution(1600, 900, 3, 1)).toBe(2);
    expect(figureResolution(100, 100, 1, 0.1)).toBe(0.25);
  });
});
