import { describe, expect, it } from "vitest";
import {
  CONTRACTS,
  checkGroups,
  darkerShade,
  extractHexes,
  gzipBytes,
  heightFromFeetToTop,
  heightRatioPercent,
  isolateGroup,
  multiplyTint,
  darkShare,
  PREVIEW_TINTS,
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

describe("isolateGroup", () => {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 800" width="400" height="800">',
    '<g id="body"><rect width="10" height="10" fill="#E8B98F"/></g>',
    '<g id="head"><circle r="5"/></g>',
    '<g id="eyes_closed" display="none"><path d="M0 0L5 5"/></g>',
    '<g id="arm_left" data-pivot="10,20" transform="rotate(5 10 20)"><rect id="sleeve" width="3" height="9"/><g id="accent_arm_left" fill="#F77F00"><rect width="2" height="2"/></g></g>',
    '<g id="arm_right" data-pivot="30,20"><rect width="3" height="9"/></g>',
    "</svg>",
  ].join("\n");
  const ids = (s: string): string[] =>
    [...s.matchAll(/<g\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1] ?? "");

  it("keeps the root svg element and its viewBox", () => {
    const out = isolateGroup(svg, "head");
    expect(out).toMatch(/^\s*<svg\b/);
    expect(out).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(out).toContain('viewBox="0 0 400 800"');
    expect(out.trim().endsWith("</svg>")).toBe(true);
  });

  it("drops sibling groups and keeps the target content", () => {
    const out = isolateGroup(svg, "head");
    expect(ids(out)).toEqual(["head"]);
    expect(out).toContain('<circle r="5"/>');
    expect(out).not.toContain("#E8B98F");
    expect(out).not.toContain("arm_left");
  });

  it("shows a hidden target by dropping its display none", () => {
    const out = isolateGroup(svg, "eyes_closed");
    expect(ids(out)).toEqual(["eyes_closed"]);
    expect(out).not.toContain("display");
    expect(out).toContain('d="M0 0L5 5"');
  });

  it("keeps a nested accent's parent transform and drops the parent's other children", () => {
    const out = isolateGroup(svg, "accent_arm_left");
    expect(out).toContain('transform="rotate(5 10 20)"');
    expect(ids(out)).toContain("accent_arm_left");
    expect(out).not.toContain('id="sleeve"');
    expect(out).not.toContain('height="9"');
    expect(out).not.toContain("arm_right");
    expect(out).not.toContain('id="body"');
  });

  it("throws on an unknown id and names it", () => {
    expect(() => isolateGroup(svg, "nope_group")).toThrow(/nope_group/);
  });

  it("returns valid standalone svg with balanced tags", () => {
    for (const id of ["body", "eyes_closed", "accent_arm_left"]) {
      const out = isolateGroup(svg, id);
      const opens = (out.match(/<g\b/g) ?? []).length;
      const closes = (out.match(/<\/g>/g) ?? []).length;
      expect(opens).toBe(closes);
      expect((out.match(/<svg\b/g) ?? []).length).toBe(1);
      expect((out.match(/<\/svg>/g) ?? []).length).toBe(1);
    }
  });
});

describe("tint preview helpers (#65 AC 7)", () => {
  const px = (...v: number[]): Uint8ClampedArray => new Uint8ClampedArray(v);
  it("multiplyTint: white times the tint gives the tint", () => {
    expect([...multiplyTint(px(255, 255, 255, 255), "#A8B8D8")]).toEqual([0xa8, 0xb8, 0xd8, 255]);
  });
  it("multiplyTint: #FFFFFF leaves the image unchanged", () => {
    const img = px(10, 200, 77, 255, 0, 0, 0, 255);
    expect([...multiplyTint(img, "#FFFFFF")]).toEqual([...img]);
  });
  it("multiplyTint: alpha is kept and the input is not changed", () => {
    const img = px(100, 100, 100, 40);
    const out = multiplyTint(img, "#808080");
    expect(out[3]).toBe(40);
    expect(Math.abs((out[0] as number) - 50)).toBeLessThanOrEqual(1);
    expect([...img]).toEqual([100, 100, 100, 40]);
  });
  it("darkShare: all black is 1, all white is 0", () => {
    expect(darkShare(px(0, 0, 0, 255, 0, 0, 0, 255))).toBe(1);
    expect(darkShare(px(255, 255, 255, 255, 255, 255, 255, 255))).toBe(0);
  });
  it("darkShare: half dark is 0.5", () => {
    expect(darkShare(px(0, 0, 0, 255, 255, 255, 255, 255))).toBe(0.5);
  });
  it("darkShare: a pixel exactly at the line does not count (strictly below)", () => {
    expect(darkShare(px(255, 255, 255, 255), 1)).toBe(0);
    expect(darkShare(px(0, 0, 0, 255), 0)).toBe(0);
  });
  it("PREVIEW_TINTS holds the AC 7 fixture", () => {
    expect(PREVIEW_TINTS).toEqual({ low: "#A8B8D8", bright: "#FFE8C0" });
  });
  it("CONTRACTS.cart requires the eight cart groups", () => {
    expect(CONTRACTS["cart"]?.required).toEqual(
      expect.arrayContaining([
        "cart_body",
        "wheels",
        "shafts",
        "tarp",
        "rope",
        "lantern",
        "trunk",
        "tag",
      ]),
    );
  });
  it("preview.ts has a --tint option and the README documents it", async () => {
    const { readFileSync } = await import("node:fs");
    const base = new URL("../tools/art/", import.meta.url);
    expect(readFileSync(new URL("preview.ts", base), "utf8")).toContain("--tint");
    expect(readFileSync(new URL("README.md", base), "utf8")).toContain("--tint");
  });
});
