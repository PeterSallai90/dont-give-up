import { describe, expect, it } from "vitest";
import {
  CONTRACTS,
  checkGroups,
  darkerShade,
  extractHexes,
  gzipBytes,
  heightFromFeetToTop,
  heightRatioPercent,
  hexToRgb,
  maskHeight,
  rgbToHsl,
  silhouetteDifference,
  svgDataUri,
  svgFromDataUri,
  type Mask,
} from "../tools/art/lib";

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

describe("group contract (#20)", () => {
  const legs = ["leg_front_left", "leg_front_right", "leg_back_left", "leg_back_right"];
  const dogContract = CONTRACTS["dog"] as NonNullable<(typeof CONTRACTS)[string]>;
  const dog = (
    omit: string[] = [],
    tweak: (id: string, attrs: string) => string = (_, a) => a,
  ): string => {
    const c = dogContract;
    const g = c.required
      .filter((id) => !omit.includes(id))
      .map((id) => {
        let attrs = `id="${id}"`;
        if (c.pivot?.includes(id)) attrs += ' data-pivot="1 2"';
        if (c.hidden?.includes(id)) attrs += ' display="none"';
        return `<g ${tweak(id, attrs)}/>`;
      });
    return `<svg>${g.join("")}</svg>`;
  };
  const run = (svg: string): ReturnType<typeof checkGroups> => {
    const c = dogContract;
    return checkGroups(svg, c.required, c);
  };
  it("Patch requires four legs, no accent", () => {
    expect(CONTRACTS["dog"]?.required).toEqual(expect.arrayContaining(legs));
    expect(CONTRACTS["dog"]?.required).not.toContain("accent");
  });
  it("a correct dog fixture passes", () => {
    const r = run(dog());
    expect([r.missing, r.noPivot, r.notHidden, r.duplicates]).toEqual([[], [], [], []]);
  });
  it("a dog without legs fails", () => {
    expect(run(dog(legs)).missing).toEqual(legs);
  });
  it("fails on a limb without data-pivot and on a group that is not hidden", () => {
    const r = run(
      dog([], (id, a) =>
        id === "leg_back_left" ? 'id="leg_back_left"' : id === "collar" ? 'id="collar"' : a,
      ),
    );
    expect(r.noPivot).toEqual(["leg_back_left"]);
    expect(r.notHidden).toEqual(["collar"]);
  });
  it("humans need pivots on arms and legs", () => {
    expect(CONTRACTS["mira"]?.pivot).toEqual(["arm_left", "arm_right", "leg_left", "leg_right"]);
  });
});

describe("Patch back height", () => {
  it("is measured from the feet line of the whole figure to the top of the body alone", () => {
    const full = rect(20, 100, 5, 10, 15, 89);
    const body = rect(20, 100, 5, 40, 15, 70);
    expect(heightFromFeetToTop(full, body)).toBe(50);
    expect(maskHeight(full)).toBe(80);
  });
});

describe("svg data URI", () => {
  it("round-trips what svgDataUri produces, including non-ASCII text", () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><g id="body"/><!-- Pöttyös é --></svg>';
    expect(svgFromDataUri(svgDataUri(svg))).toBe(svg);
  });
  it("decodes percent-encoded URIs too", () => {
    expect(
      svgFromDataUri("data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg a='1'/>")),
    ).toBe("<svg a='1'/>");
  });
});
