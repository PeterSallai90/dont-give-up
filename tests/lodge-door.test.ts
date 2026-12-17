// The lodge door and the family have the same proportion inside (cabin) and outside (wood_path):
// owner playtest of PR #135, technical plan addendum of #109. The numbers come from the SVG files
// and from PLACEMENTS; only the tolerances are written here. Board px (1600 x 1200).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIGURE_BOXES, PLACEMENTS } from "../src/game/figure-placement";
import { FOCAL } from "./helpers/figure-geometry";
import { byId, parseSvg, type El } from "./helpers/svg-art";

const svgOf = (scene: string): El =>
  parseSvg(readFileSync(`src/assets/scenes/${scene}.svg`, "utf8"));

/** The matrix of the lodge group (a, d, e, f of a scale and a shift); identity when absent. */
function lodgeMap(root: El): { s: number; e: number; f: number } {
  const t = byId(root, "lodge")?.attrs["transform"];
  if (!t) return { s: 1, e: 0, f: 0 };
  const m = /^matrix\(\s*([-\d.]+)\s+0\s+0\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\)$/.exec(t);
  if (!m) throw new Error(`unexpected lodge transform: ${t}`);
  expect(m[1]).toBe(m[2]);
  return { s: Number(m[1]), e: Number(m[3]), f: Number(m[4]) };
}

/** The door frame (first rect of #door, outline not counted) on the board. */
function doorFrame(scene: string): { x: number; y: number; w: number; h: number } {
  const root = svgOf(scene);
  const rect = byId(root, "door")?.children.find((c) => c.name === "rect");
  if (!rect) throw new Error(`${scene}: no rect in #door`);
  const { s, e, f } = lodgeMap(root);
  const n = (k: string): number => Number(rect.attrs[k]);
  return { x: n("x") * s + e, y: n("y") * s + f, w: n("width") * s, h: n("height") * s };
}

const miraHeight = (scene: string): number => {
  const p = PLACEMENTS[scene]?.mira;
  const b = FIGURE_BOXES.mira;
  if (!p || !b) throw new Error(`${scene}: no mira row`);
  return b.h * p.scale;
};

describe("lodge door, same proportion inside and outside (#109)", () => {
  it("door height / Mira's height is the same in cabin and wood_path within 3 %", () => {
    const inside = doorFrame("cabin").h / miraHeight("cabin");
    const outside = doorFrame("wood_path").h / miraHeight("wood_path");
    expect(Math.abs(outside / inside - 1)).toBeLessThanOrEqual(0.03);
  });

  it("door width / height is the same in cabin and wood_path within 10 %", () => {
    const a = doorFrame("cabin");
    const b = doorFrame("wood_path");
    expect(Math.abs(b.w / b.h / (a.w / a.h) - 1)).toBeLessThanOrEqual(0.1);
  });

  it("the door step stays: the door frame ends at the ground line 737 or 738", () => {
    const d = doorFrame("wood_path");
    expect(d.y + d.h).toBeGreaterThanOrEqual(736);
    expect(d.y + d.h).toBeLessThanOrEqual(739);
  });

  describe("the sign with the lark", () => {
    const sign = (): { x0: number; y0: number; x1: number; y1: number } => {
      const root = svgOf("wood_path");
      const path = byId(root, "lark")?.children.find((c) => c.name === "path");
      if (!path) throw new Error("no path in #lark");
      const d = path.attrs["d"] ?? "";
      expect(d, "the sign outline is absolute M, L and Z only").toMatch(/^[MLZ\d\s.,-]+$/);
      const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const xs = nums.filter((_, i) => i % 2 === 0);
      const ys = nums.filter((_, i) => i % 2 === 1);
      const { s, e, f } = lodgeMap(root);
      return {
        x0: Math.min(...xs) * s + e,
        x1: Math.max(...xs) * s + e,
        y0: Math.min(...ys) * s + f,
        y1: Math.max(...ys) * s + f,
      };
    };

    it("lies inside FOCAL.wood_path", () => {
      const r = sign();
      const f = (FOCAL["wood_path"] ?? [])[0];
      if (!f) throw new Error("no focal rect");
      expect(r.x0).toBeGreaterThanOrEqual(f.x0);
      expect(r.x1).toBeLessThanOrEqual(f.x1);
      expect(r.y0).toBeGreaterThanOrEqual(f.y0);
      expect(r.y1).toBeLessThanOrEqual(f.y1);
    });

    it("is at least 170 board px wide and starts at y 248 or lower (the 20:9 crop)", () => {
      const r = sign();
      expect(r.x1 - r.x0).toBeGreaterThanOrEqual(170);
      expect(r.y0).toBeGreaterThanOrEqual(248);
    });

    it("ends at or above the top of the door frame", () => {
      expect(sign().y1).toBeLessThanOrEqual(doorFrame("wood_path").y);
    });
  });

  it("the three standing figures share one scale in cabin and in wood_path", () => {
    for (const scene of ["cabin", "wood_path"]) {
      const row = PLACEMENTS[scene] ?? {};
      const scales = (["mira", "lili", "dani"] as const).map((id) => row[id]?.scale);
      expect(
        scales.every((s) => typeof s === "number"),
        scene,
      ).toBe(true);
      expect(new Set(scales).size, scene).toBe(1);
    }
  });
});
