import { describe, expect, it } from "vitest";
import {
  checkGroups,
  darkerShade,
  extractHexes,
  gzipBytes,
  heightRatioPercent,
  hexToRgb,
  maskHeight,
  rgbToHsl,
  silhouetteDifference,
  type Mask,
} from "../tools/art/lib.ts";

const rect = (w: number, h: number, x0: number, y0: number, x1: number, y1: number): Mask => {
  const data = new Uint8Array(w * h);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) data[y * w + x] = 1;
  return { w, h, data };
};

describe("palette shade", () => {
  it("keeps the hue, lowers the lightness, never pure black", () => {
    for (const hex of ["#4D9DE0", "#D62828", "#F4E9D8", "#E8B98F", "#2E2347", "#1B1430"]) {
      const base = rgbToHsl(...hexToRgb(hex));
      const shade = rgbToHsl(...hexToRgb(darkerShade(hex)));
      expect(shade.l).toBeLessThan(base.l);
      expect(Math.abs(shade.h - base.h)).toBeLessThan(3);
      expect(darkerShade(hex)).not.toBe("#000000");
    }
    expect(darkerShade("#000000")).not.toBe("#000000");
  });
  it("rejects a bad hex", () => {
    expect(() => hexToRgb("blue")).toThrow();
  });
  it("extracts distinct upper-case hexes", () => {
    expect(extractHexes('<path fill="#d62828" stroke="#D62828"/><g fill="#fff"/>')).toEqual([
      "#D62828",
      "#FFFFFF",
    ]);
  });
});

describe("gzip", () => {
  it("is smaller than a repetitive input", () => {
    expect(gzipBytes("a".repeat(5000))).toBeLessThan(100);
  });
});

describe("group check", () => {
  const svg = `<svg viewBox="0 0 10 10"><g id="body"/><g id="arm_left" data-pivot="3 4"/>
    <g id="face_happy" display="none"/><g id="body"/></svg>`;
  it("lists groups, pivots, hidden, missing and duplicates", () => {
    const r = checkGroups(svg, ["body", "head"]);
    expect(r.groups.map((g) => g.id)).toEqual(["body", "arm_left", "face_happy", "body"]);
    expect(r.groups[1]?.pivot).toBe("3 4");
    expect(r.groups[2]?.hidden).toBe(true);
    expect(r.missing).toEqual(["head"]);
    expect(r.duplicates).toEqual(["body"]);
    expect(r.imageElements).toBe(0);
  });
  it("finds embedded raster", () => {
    expect(checkGroups('<svg><image href="data:image/png;base64,AA"/></svg>').imageElements).toBe(
      1,
    );
  });
});

describe("height ratio and silhouette difference", () => {
  it("computes a percentage", () => {
    expect(heightRatioPercent(83, 100)).toBe(83);
    expect(() => heightRatioPercent(1, 0)).toThrow();
  });
  it("measures mask height", () => {
    expect(maskHeight(rect(10, 10, 2, 3, 5, 7))).toBe(5);
  });
  it("is 0 for identical shapes even when shifted", () => {
    expect(silhouetteDifference(rect(20, 20, 2, 2, 5, 9), rect(20, 20, 10, 5, 13, 12))).toBe(0);
  });
  it("is 0.5 for a half-height shape of the same width", () => {
    const d = silhouetteDifference(rect(20, 20, 0, 0, 3, 9), rect(20, 20, 0, 5, 3, 9));
    expect(d).toBeCloseTo(0.5, 5);
  });
  it("rejects an empty mask", () => {
    expect(() =>
      silhouetteDifference(rect(5, 5, 0, 0, 1, 1), { w: 5, h: 5, data: new Uint8Array(25) }),
    ).toThrow();
  });
});
