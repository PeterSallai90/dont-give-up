import { readFileSync } from "node:fs";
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
  darkShare,
  hexToRgb,
  maskHeight,
  rgbToHsl,
  silhouetteDifference,
  svgDataUri,
  svgFromDataUri,
  type Mask,
} from "../tools/art/lib";
import * as libAll from "../tools/art/lib";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { apply, lib, palette, sources, type Box } from "./helpers/intro";

const brightShare = (...args: [Uint8ClampedArray, number?]): number =>
  (
    libAll as unknown as { brightShare: (...a: [Uint8ClampedArray, number?]) => number }
  ).brightShare(...args);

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

describe("readout helpers (#65 AC 7)", () => {
  const px = (...v: number[]): Uint8ClampedArray => new Uint8ClampedArray(v);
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
  it("brightShare: all white is 1, all black is 0", () => {
    expect(brightShare(px(255, 255, 255, 255, 255, 255, 255, 255))).toBe(1);
    expect(brightShare(px(0, 0, 0, 255, 0, 0, 0, 255))).toBe(0);
  });
  it("brightShare: half bright is 0.5", () => {
    expect(brightShare(px(0, 0, 0, 255, 255, 255, 255, 255))).toBe(0.5);
  });
  it("brightShare: a pixel exactly at the line does not count (strictly above)", () => {
    expect(brightShare(px(255, 255, 255, 255), 1)).toBe(0);
    expect(brightShare(px(0, 0, 0, 255), 0)).toBe(0);
  });
  it("brightShare: default line is luminance 0.35 (mid grey 128 is below, 160 is above)", () => {
    expect(brightShare(px(128, 128, 128, 255))).toBe(0);
    expect(brightShare(px(160, 160, 160, 255))).toBe(1);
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
  it("the --tint fixture is gone from lib.ts, preview.ts and the README", () => {
    const base = new URL("../tools/art/", import.meta.url);
    expect(readFileSync(new URL("lib.ts", base), "utf8")).not.toMatch(/multiplyTint|PREVIEW_TINTS/);
    expect(readFileSync(new URL("preview.ts", base), "utf8")).not.toContain("--tint");
    expect(readFileSync(new URL("README.md", base), "utf8")).not.toContain("--tint");
  });
  it("preview.ts has a --readout option and the README documents it", () => {
    const base = new URL("../tools/art/", import.meta.url);
    expect(readFileSync(new URL("preview.ts", base), "utf8")).toContain("--readout");
    expect(readFileSync(new URL("README.md", base), "utf8")).toContain("--readout");
  });
});

describe("bleak palette sets (#65 AC 20)", () => {
  type Api = {
    BLEAK_SET: Record<string, string>;
    BLEAK_ACCENT: string;
    DETAIL_WARM: readonly string[];
    allowedHexes: (scope: "base" | "details") => Set<string>;
  };
  const load = async (): Promise<Api> => (await import("../tools/art/palette")) as unknown as Api;
  const up = (s: Set<string>): Set<string> => new Set([...s].map((h) => h.toUpperCase()));
  it("BLEAK_SET has named 6-digit hex entries, none #000000", async () => {
    const { BLEAK_SET } = await load();
    const entries = Object.entries(BLEAK_SET);
    expect(entries.length).toBeGreaterThan(0);
    for (const [name, hex] of entries) {
      expect(name).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(hex.toUpperCase()).not.toBe("#000000");
    }
  });
  it("BLEAK_ACCENT names one entry of the set", async () => {
    const { BLEAK_SET, BLEAK_ACCENT } = await load();
    expect(Object.keys(BLEAK_SET)).toContain(BLEAK_ACCENT);
  });
  it("DETAIL_WARM names only keys of PALETTE", async () => {
    const { DETAIL_WARM } = await load();
    const { PALETTE } = await import("../tools/art/lib");
    expect(DETAIL_WARM.length).toBeGreaterThan(0);
    for (const k of DETAIL_WARM) expect(Object.keys(PALETTE)).toContain(k);
  });
  it("allowedHexes(base) is the entries plus one darker shade of each, no warm detail hex", async () => {
    const api = await load();
    const { PALETTE } = await import("../tools/art/lib");
    const base = up(api.allowedHexes("base"));
    const entries = Object.values(api.BLEAK_SET).map((h) => h.toUpperCase());
    const expected = new Set([...entries, ...entries.map((h) => darkerShade(h).toUpperCase())]);
    expect(base).toEqual(expected);
    for (const k of api.DETAIL_WARM) {
      const hex = (PALETTE[k] as string).toUpperCase();
      if (!entries.includes(hex)) expect(base.has(hex), k).toBe(false);
    }
  });
  it("allowedHexes(details) is a superset of base and holds the warm detail hexes", async () => {
    const api = await load();
    const { PALETTE } = await import("../tools/art/lib");
    const base = up(api.allowedHexes("base"));
    const det = up(api.allowedHexes("details"));
    for (const h of base) expect(det.has(h)).toBe(true);
    for (const k of api.DETAIL_WARM)
      expect(det.has((PALETTE[k] as string).toUpperCase()), k).toBe(true);
  });
  it("a made-up hex and #000000 are not allowed in either scope", async () => {
    const api = await load();
    for (const scope of ["base", "details"] as const) {
      const set = up(api.allowedHexes(scope));
      expect(set.has("#000000")).toBe(false);
      expect(set.has("#123457")).toBe(false);
    }
  });
});

// ---- #66: geometry helpers of tools/art/lib.ts (parse, flatten, boxes, overlap, strokes, signatures)
const near = (a: number, b: number, tol = 0.5): void =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);
const nearBox = (b: Box | null, e: Box, tol = 0.5): void => {
  expect(b).not.toBeNull();
  if (!b) return;
  near(b.x0, e.x0, tol);
  near(b.y0, e.y0, tol);
  near(b.x1, e.x1, tol);
  near(b.y1, e.y1, tol);
};
const wrap = (inner: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">${inner}</svg>`;

describe("#66 parseTransform", () => {
  it("is the identity for nothing", async () => {
    const L = await lib();
    expect(L.parseTransform(undefined)).toEqual([1, 0, 0, 1, 0, 0]);
    expect(L.parseTransform("")).toEqual([1, 0, 0, 1, 0, 0]);
  });
  it("reads translate with one or two numbers, spaces or commas", async () => {
    const L = await lib();
    expect(L.parseTransform("translate(50 0)")).toEqual([1, 0, 0, 1, 50, 0]);
    expect(L.parseTransform("translate(5,7)")).toEqual([1, 0, 0, 1, 5, 7]);
    expect(L.parseTransform("translate(5)")).toEqual([1, 0, 0, 1, 5, 0]);
  });
  it("reads scale and matrix", async () => {
    const L = await lib();
    expect(L.parseTransform("scale(2)")).toEqual([2, 0, 0, 2, 0, 0]);
    expect(L.parseTransform("scale(2 3)")).toEqual([2, 0, 0, 3, 0, 0]);
    expect(L.parseTransform("matrix(1 2 3 4 5 6)")).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it("reads rotate about the origin and about a centre", async () => {
    const L = await lib();
    const r = L.parseTransform("rotate(90)");
    near(apply(r, 1, 0)[0], 0, 1e-9);
    near(apply(r, 1, 0)[1], 1, 1e-9);
    const c = L.parseTransform("rotate(-16 650 880)");
    near(apply(c, 650, 880)[0], 650, 1e-6);
    near(apply(c, 650, 880)[1], 880, 1e-6);
    near(apply(c, 651, 880)[0], 650 + Math.cos((-16 * Math.PI) / 180), 1e-6);
    near(apply(c, 651, 880)[1], 880 + Math.sin((-16 * Math.PI) / 180), 1e-6);
  });
  it("applies a list right to left, as SVG does (the cart_camp transform)", async () => {
    const L = await lib();
    const m = L.parseTransform("translate(50 0) rotate(-16 650 880)");
    const [x, y] = apply(m, 650, 880);
    near(x, 700, 1e-6);
    near(y, 880, 1e-6);
  });
});

describe("#66 flattenPath", () => {
  const bbox = (pts: [number, number][]): Box => ({
    x0: Math.min(...pts.map((p) => p[0])),
    y0: Math.min(...pts.map((p) => p[1])),
    x1: Math.max(...pts.map((p) => p[0])),
    y1: Math.max(...pts.map((p) => p[1])),
  });
  it("keeps straight segments and splits subpaths at M", async () => {
    const L = await lib();
    const sub = L.flattenPath("M0 0 L10 0 L10 10 M5 5 L6 6");
    expect(sub.length).toBe(2);
    expect(sub[0]).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    expect(sub[1]).toEqual([
      [5, 5],
      [6, 6],
    ]);
  });
  it("reads H, V, relative commands and Z", async () => {
    const L = await lib();
    const sub = L.flattenPath("m10 10 h20 v20 h-20 z");
    expect(sub.length).toBe(1);
    nearBox(bbox(sub[0] ?? []) as Box, { x0: 10, y0: 10, x1: 30, y1: 30 }, 1e-9);
  });
  it("flattens a cubic within the tolerance (absolute and relative agree)", async () => {
    const L = await lib();
    const a = L.flattenPath("M0 0 C0 10 10 10 10 0", 0.1)[0] ?? [];
    const r = L.flattenPath("m0 0 c0 10 10 10 10 0", 0.1)[0] ?? [];
    expect(a[0]).toEqual([0, 0]);
    expect(a[a.length - 1]).toEqual([10, 0]);
    near(bbox(a).y1, 7.5, 0.15);
    near(bbox(r).y1, 7.5, 0.15);
    expect(a.length).toBeGreaterThan(4);
  });
  it("flattens a quadratic", async () => {
    const L = await lib();
    near(bbox(L.flattenPath("M0 0 Q5 10 10 0", 0.1)[0] ?? []).y1, 5, 0.15);
  });
  it("flattens an arc (cart.svg uses them): a half circle over the top", async () => {
    const L = await lib();
    const b = bbox(L.flattenPath("M0 0 A10 10 0 0 1 20 0", 0.1)[0] ?? []);
    near(b.y0, -10, 0.3);
    near(b.y1, 0, 0.3);
    near(b.x0, 0, 0.3);
    near(b.x1, 20, 0.3);
  });
});

describe("#66 groupBox", () => {
  it("is null for a missing id", async () => {
    const L = await lib();
    expect(L.groupBox(wrap('<g id="a"><rect width="1" height="1"/></g>'), "b")).toBeNull();
  });
  it("applies the group's own transform to every shape type", async () => {
    const L = await lib();
    const svg = wrap(
      '<g id="a" transform="translate(100 50)"><rect x="0" y="0" width="10" height="20"/><circle cx="50" cy="50" r="5"/></g>',
    );
    nearBox(L.groupBox(svg, "a"), { x0: 100, y0: 50, x1: 155, y1: 105 });
  });
  it("applies the transforms of the ancestors above the group too", async () => {
    const L = await lib();
    const svg = wrap(
      '<g transform="translate(10 0)"><g id="n" transform="translate(5 0)"><rect x="0" y="0" width="10" height="20"/></g></g>',
    );
    nearBox(L.groupBox(svg, "n"), { x0: 15, y0: 0, x1: 25, y1: 20 });
  });
  it("rotates (90 degrees turns x, y into -y, x)", async () => {
    const L = await lib();
    const svg = wrap(
      '<g id="r" transform="rotate(90)"><rect x="0" y="0" width="10" height="20"/></g>',
    );
    nearBox(L.groupBox(svg, "r"), { x0: -20, y0: 0, x1: 0, y1: 10 });
  });
  it("adds half the stroke width", async () => {
    const L = await lib();
    const svg = wrap(
      '<g id="s"><path d="M0 0 L10 0" stroke="#111111" stroke-width="4" fill="none"/></g>',
    );
    nearBox(L.groupBox(svg, "s"), { x0: -2, y0: -2, x1: 12, y1: 2 });
  });
  it("reads paths with curves and skips display none", async () => {
    const L = await lib();
    const svg = wrap(
      '<g id="p"><path d="M0 0 C0 10 10 10 10 0" fill="#111111"/><rect x="500" y="500" width="9" height="9" display="none"/></g>',
    );
    nearBox(L.groupBox(svg, "p"), { x0: 0, y0: 0, x1: 10, y1: 7.5 }, 0.3);
  });
  it("is the box of the real cart_body under the cart_camp transform (about x 512 to 1068, within 20)", async () => {
    const L = await lib();
    const camp = sources().cartCamp;
    const b = L.groupBox(camp, "cart_body");
    expect(b).not.toBeNull();
    near(b?.x0 ?? 0, 512, 20);
    near(b?.x1 ?? 0, 1068, 20);
  });
});

describe("#66 overlapShare", () => {
  it("is the share of a's area inside b", async () => {
    const L = await lib();
    const a: Box = { x0: 0, y0: 0, x1: 10, y1: 10 };
    expect(L.overlapShare(a, { x0: 5, y0: 0, x1: 15, y1: 10 })).toBeCloseTo(0.5, 9);
    expect(L.overlapShare(a, { x0: 20, y0: 0, x1: 30, y1: 10 })).toBe(0);
    expect(L.overlapShare(a, { x0: -5, y0: -5, x1: 20, y1: 20 })).toBe(1);
    expect(L.overlapShare({ x0: 2, y0: 2, x1: 4, y1: 4 }, a)).toBe(1);
    expect(L.overlapShare(a, { x0: 2, y0: 2, x1: 4, y1: 4 })).toBeCloseTo(0.04, 9);
  });
  it("touching edges share nothing; an empty box shares 0", async () => {
    const L = await lib();
    expect(
      L.overlapShare({ x0: 0, y0: 0, x1: 10, y1: 10 }, { x0: 10, y0: 0, x1: 20, y1: 10 }),
    ).toBe(0);
    expect(L.overlapShare({ x0: 3, y0: 3, x1: 3, y1: 9 }, { x0: 0, y0: 0, x1: 10, y1: 10 })).toBe(
      0,
    );
  });
});

describe("#66 strokeCoverage", () => {
  const band = wrap(
    '<g id="s"><path d="M0 0 L100 0" fill="none" stroke="#111111" stroke-width="20"/></g><g id="other"><rect x="0" y="0" width="100" height="100"/></g>',
  );
  it("is the share of the box's cells within half the stroke width of the strokes", async () => {
    const L = await lib();
    near(L.strokeCoverage(band, "s", { x0: 0, y0: -50, x1: 100, y1: 50 }, 2), 0.2, 0.05);
  });
  it("is 0 away from the strokes and about 1 inside the band", async () => {
    const L = await lib();
    expect(L.strokeCoverage(band, "s", { x0: 0, y0: 30, x1: 100, y1: 60 }, 2)).toBe(0);
    expect(L.strokeCoverage(band, "s", { x0: 5, y0: -5, x1: 95, y1: 5 }, 2)).toBeGreaterThanOrEqual(
      0.95,
    );
  });
  it("counts only the strokes of the named group (a fill is not a stroke)", async () => {
    const L = await lib();
    expect(L.strokeCoverage(band, "other", { x0: 0, y0: 0, x1: 100, y1: 100 }, 5)).toBe(0);
  });
});

describe("#66 leafSignatures", () => {
  const svg = wrap(
    '<g id="a"><g transform="rotate(5)"><path id="x" d="M0 0"   fill="#ffffff"/></g><circle id="y" cx="1" cy="2" r="3"/><g id="n"><rect width="1" height="2"/></g></g><g id="b"><path d="M9 9"/></g>',
  );
  it("lists the source of each leaf under the id, id removed, whitespace collapsed, wrappers ignored", async () => {
    const L = await lib();
    expect(L.leafSignatures(svg, "a")).toEqual([
      '<path d="M0 0" fill="#ffffff"/>',
      '<circle cx="1" cy="2" r="3"/>',
      '<rect width="1" height="2"/>',
    ]);
  });
  it("is the same for the same shape under another wrapper or transform", async () => {
    const L = await lib();
    const other = wrap(
      '<g id="q" transform="translate(9 9)"><path id="z" d="M0 0" fill="#ffffff"/></g>',
    );
    expect(L.leafSignatures(other, "q")).toEqual(['<path d="M0 0" fill="#ffffff"/>']);
  });
  it("is empty for a missing id and sees a change of one digit", async () => {
    const L = await lib();
    expect(L.leafSignatures(svg, "nope")).toEqual([]);
    expect(L.leafSignatures(svg, "b")).not.toEqual(
      L.leafSignatures(svg.replace("M9 9", "M9 8"), "b"),
    );
  });
});

describe("#66 palette scopes", () => {
  const up = (s: Set<string>): Set<string> => new Set([...s].map((h) => h.toUpperCase()));
  it("worn: the worn family tones and shades only (no gaunt, mended, #20 or full-red tone)", async () => {
    const P = await palette();
    const w = up(P.allowedHexes("worn"));
    for (const h of [
      "#E1C2A8",
      "#D7A49D",
      "#B3504D",
      "#2E2347",
      "#F4E9D8",
      "#FFD166",
      "#4D9DE0",
      "#5FAD56",
      "#8E4B2C",
    ])
      expect(w.has(h), h).toBe(true);
    expect(w.has(darkerShade("#E1C2A8").toUpperCase())).toBe(true);
    for (const h of [
      "#D9CCBF",
      "#CFB4B0",
      "#F0B98F",
      "#EE9382",
      "#E8B98F",
      "#E8877A",
      "#D62828",
      "#BF7340",
      "#000000",
    ])
      expect(w.has(h), h).toBe(false);
  });
  it("carter_stills: carter.svg's tones without #F77F00 and #B25B00, plus the muffler and its shade", async () => {
    const P = await palette();
    const c = up(P.allowedHexes("carter_stills"));
    const carter = extractHexes(sources().carter).filter(
      (h) => !["#F77F00", "#B25B00"].includes(h),
    );
    for (const h of carter) expect(c.has(h), h).toBe(true);
    expect(c.has("#BF7340")).toBe(true);
    expect(c.has(darkerShade("#BF7340").toUpperCase())).toBe(true);
    for (const h of ["#F77F00", "#B25B00", "#D62828", "#000000"]) expect(c.has(h), h).toBe(false);
  });
  it("the existing scopes are unchanged (base has no character tone, characters has no muffler)", async () => {
    const P = await palette();
    expect(up(P.allowedHexes("base")).has("#E1C2A8")).toBe(false);
    expect(up(P.allowedHexes("characters")).has("#BF7340")).toBe(false);
  });
});

describe("#66 gzip budget of the CLI", () => {
  const run = (dir: string): { status: number | null; out: string } => {
    const root = mkdtempSync(join(tmpdir(), "intro-gzip-"));
    try {
      mkdirSync(join(root, dir), { recursive: true });
      // incompressible enough to land between the 60 KB character and the 150 KB scene budget
      const body = randomBytes(120_000).toString("hex");
      const file = join(root, dir, "big.svg");
      writeFileSync(file, `<svg><!-- ${body} --></svg>`);
      const r = spawnSync(process.execPath, ["--import", "tsx", "tools/art/gzip.ts", file], {
        cwd: fileURLToPath(new URL("..", import.meta.url)),
        encoding: "utf8",
      });
      return { status: r.status, out: r.stdout + r.stderr };
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  };
  it("a file under intro/ gets the 150 KB scene budget, not the 60 KB one", () => {
    const r = run("intro");
    expect(r.out).toMatch(/budget 150 KB/);
    expect(r.status).toBe(0);
  });
  it("the same file elsewhere stays over the 60 KB budget", () => {
    const r = run("characters");
    expect(r.out).toMatch(/OVER BUDGET/);
    expect(r.status).toBe(1);
  });
});
