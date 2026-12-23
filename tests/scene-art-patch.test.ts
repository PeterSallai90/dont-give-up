import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FIGURE_BOXES, PLACEMENTS, type Box, type Placement } from "../src/game/figure-placement";
import { coverFit } from "../src/game/scene-fit";
import { byId, parseSvg, type El } from "./helpers/svg-art";

// #89 AC 11, 12 and 13 on the art of version C: where the three patches lie and what builds them.
// Paths use absolute M, L, C and Z only; control points are flattened, strokes are not counted
// unless a test adds them.

const svg = readFileSync("src/assets/scenes/cabin.svg", "utf8");
const root = parseSvg(svg);
const NAMES = ["poor", "fair", "good"] as const;
type Name = (typeof NAMES)[number];
type Point = readonly [number, number];

function outline(d: string): Point[] {
  const out: Point[] = [];
  let at: Point = [0, 0];
  for (const m of d.matchAll(/([A-Za-z])([^A-Za-z]*)/gu)) {
    const n = ((m[2] as string).match(/-?\d*\.?\d+/gu) ?? []).map(Number);
    const c = m[1] as string;
    if (c === "M" || c === "L") {
      for (let i = 0; i < n.length; i += 2) out.push((at = [n[i] as number, n[i + 1] as number]));
    } else if (c === "C") {
      for (let i = 0; i < n.length; i += 6) {
        const [x1, y1, x2, y2, x, y] = n.slice(i, i + 6) as [
          number,
          number,
          number,
          number,
          number,
          number,
        ];
        const [x0, y0] = at;
        for (let t = 0.05; t <= 1.001; t += 0.05) {
          const u = 1 - t;
          const at3 = (a: number, b: number, c2: number, e: number): number =>
            u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c2 + t * t * t * e;
          out.push([at3(x0, x1, x2, x), at3(y0, y1, y2, y)]);
        }
        at = [x, y];
      }
    } else if (c !== "Z") throw new Error("path command " + c);
  }
  return out;
}

interface Shape {
  el: El;
  points: Point[];
}
/** The filled shapes of one patch group, without its shade copy (the last child). */
function shapes(name: Name): Shape[] {
  const g = byId(root, "detail_patch_" + name) as El;
  return g.children
    .slice(0, -1)
    .filter((e) => e.attrs["fill"] !== "none")
    .map((el) => ({ el, points: outline(el.attrs["d"] ?? "") }));
}
const body = (name: Name): Shape => shapes(name)[0] as Shape;
const xs = (p: Point[]): number[] => p.map((q) => q[0]);
const ys = (p: Point[]): number[] => p.map((q) => q[1]);
const boundsOf = (name: Name): { x0: number; y0: number; x1: number; y1: number } => {
  const p = shapes(name).flatMap((s) => s.points);
  const half = 2;
  return {
    x0: Math.min(...xs(p)) - half,
    y0: Math.min(...ys(p)) - half,
    x1: Math.max(...xs(p)) + half,
    y1: Math.max(...ys(p)) + half,
  };
};

function inside([x, y]: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i] as Point;
    const [bx, by] = poly[j] as Point;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

const fill = outline((byId(root, "wall_hole_fill") as El).attrs["d"] ?? "");
/** The points of the hole's daylight (a 2 px grid) that no shape of the patch covers. */
function open(name: Name): Point[] {
  const out: Point[] = [];
  for (let x = Math.min(...xs(fill)) + 1; x < Math.max(...xs(fill)); x += 2)
    for (let y = Math.min(...ys(fill)) + 1; y < Math.max(...ys(fill)); y += 2)
      if (inside([x, y], fill) && !shapes(name).some((s) => inside([x, y], s.points)))
        out.push([x, y]);
  return out;
}

/** A figure's box on the board (its sheet point 800, 800 stands on the placement). */
function figureBoxes(): { id: string; x0: number; y0: number; x1: number; y1: number }[] {
  return Object.entries(PLACEMENTS["cabin"] as Record<string, Placement>).map(([id, at]) => {
    const b = FIGURE_BOXES[id as keyof typeof FIGURE_BOXES] as Box;
    const s = at.flip ? -at.scale : at.scale;
    const x = [at.x + (b.x - 800) * s, at.x + (b.x + b.w - 800) * s];
    const y = [at.y + (b.y - 800) * at.scale, at.y + (b.y + b.h - 800) * at.scale];
    return { id, x0: Math.min(...x), x1: Math.max(...x), y0: y[0] as number, y1: y[1] as number };
  });
}

interface Row {
  scene: string;
  kind: string;
  window: string;
  box: [number, number, number, number];
}
const snapshot = JSON.parse(readFileSync("tools/art/glass-snapshot.json", "utf8")) as {
  rows: Row[];
};

describe.each(NAMES)("AC 11: the %s patch on a sideways screen", (name) => {
  it.each([
    [640, 360],
    [1280, 720],
  ])("is inside the crop at %d x %d", (w, h) => {
    const b = boundsOf(name);
    const v = coverFit(w, h).visible;
    expect(b.x0).toBeGreaterThanOrEqual(v.x);
    expect(b.x1).toBeLessThanOrEqual(v.x + v.w);
    expect(b.y0).toBeGreaterThanOrEqual(v.y);
    expect(b.y1).toBeLessThanOrEqual(v.y + v.h);
  });

  it("is not covered by any cabin figure", () => {
    const b = boundsOf(name);
    for (const f of figureBoxes())
      expect(b.x1 <= f.x0 || b.x0 >= f.x1 || b.y1 <= f.y0 || b.y0 >= f.y1, f.id).toBe(true);
  });

  it("is above the story line box of every measured sideways window", () => {
    const rows = snapshot.rows.filter((r) => r.scene === "cabin" && r.kind === "line");
    expect(rows.map((r) => r.window)).toContain("640x360");
    for (const r of rows) {
      const [w, h] = r.window.split("x").map(Number) as [number, number];
      const fit = coverFit(w, h);
      expect(fit.y + boundsOf(name).y1 * fit.scale, r.window).toBeLessThanOrEqual(r.box[1]);
    }
  });
});

describe.each(NAMES)("AC 12: the %s patch on an upright phone", (name) => {
  it.each([
    [360, 640],
    [390, 844],
  ])("its right side is inside the crop at %d x %d", (w, h) => {
    const b = boundsOf(name);
    const v = coverFit(w, h).visible;
    expect(b.x1).toBeGreaterThan(v.x);
    expect(b.x1).toBeLessThanOrEqual(v.x + v.w);
    expect(b.y0).toBeGreaterThanOrEqual(v.y);
    expect(b.y1).toBeLessThanOrEqual(v.y + v.h);
  });
});

describe("AC 12: the poor gap stays on an upright phone", () => {
  it.each([
    [360, 640],
    [390, 844],
  ])("part of the gap is inside the crop at %d x %d", (w, h) => {
    const v = coverFit(w, h).visible;
    const seen = open("poor").filter(([x]) => x > v.x && x < v.x + v.w);
    expect(seen.length).toBeGreaterThan(0);
  });
});

describe("AC 13: each patch has its own build", () => {
  const lowest = (name: Name): number => Math.max(...ys(body(name).points));
  /** Shapes that hang wholly below the cloth body. */
  const drips = (name: Name): Shape[] =>
    shapes(name)
      .slice(1)
      .filter((s) => Math.min(...ys(s.points)) >= lowest(name) - 2);
  /** The straight boards: four corners, the dark wood fill. */
  const boards = (name: Name): Point[][] =>
    shapes(name)
      .filter((s) => s.el.attrs["fill"] === "#3E3B38")
      .map((s) => s.points);
  const long = (p: Point[]): { len: number; deg: number } =>
    p
      .map((a, i) => {
        const b = p[(i + 1) % p.length] as Point;
        const dx = Math.abs(b[0] - a[0]);
        const dy = Math.abs(b[1] - a[1]);
        return { len: Math.hypot(dx, dy), deg: (Math.atan2(dy, dx) * 180) / Math.PI };
      })
      .sort((a, b) => b.len - a.len)[0] as { len: number; deg: number };

  it("all three share one cloth body colour and a dark outline", () => {
    const look = NAMES.map((n) => [body(n).el.attrs["fill"], body(n).el.attrs["stroke"]]);
    expect(new Set(look.map(String)).size).toBe(1);
    expect(look[0]?.[1]).toBeTruthy();
  });

  it("the body hangs lowest on poor, then fair, then good (body only, not the boards)", () => {
    expect(lowest("good")).toBeLessThanOrEqual(lowest("fair") - 10);
    expect(lowest("fair")).toBeLessThan(lowest("poor"));
  });

  it("good and fair cover the whole hole; poor leaves a gap on its right", () => {
    expect(open("good")).toEqual([]);
    expect(open("fair")).toEqual([]);
    const gap = open("poor");
    expect(gap.length * 4, "gap area in board px").toBeGreaterThan(1000);
    const middle = (Math.min(...xs(fill)) + Math.max(...xs(fill))) / 2;
    expect(Math.min(...xs(gap))).toBeGreaterThan(middle);
  });

  it("only poor has a drip", () => {
    expect(drips("poor")).toHaveLength(1);
    expect(drips("fair")).toEqual([]);
    expect(drips("good")).toEqual([]);
  });

  it("good is a frame with exactly one straight diagonal brace", () => {
    const angles = boards("good").map((b) => long(b).deg);
    expect(angles.filter((a) => a > 10 && a < 80)).toHaveLength(1);
    expect(angles).toHaveLength(5);
  });

  it("fair is four crooked boards of different lengths", () => {
    const made = boards("fair").map(long);
    expect(made).toHaveLength(4);
    expect(new Set(made.map((m) => Math.round(m.len / 3))).size).toBe(4);
    for (const m of made) expect(Math.abs(m.deg - 90)).toBeGreaterThan(3);
  });
});
