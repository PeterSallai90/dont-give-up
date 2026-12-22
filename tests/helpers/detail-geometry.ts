// #75 AC 6: where a hope detail may stand, checked shape by shape from the SVG text (no canvas).
// The numbers are the ones of the issue body; board units of the 1600 x 1200 picture.
import {
  FIGURE_BOXES,
  PLACEMENTS,
  type Box,
  type Placement,
} from "../../src/game/figure-placement";
import { coverFit } from "../../src/game/scene-fit";
import { figureRect, overlaps } from "./figure-geometry";
import { hopeGroups } from "./hope-details";
import type { El } from "./svg-art";

export type Rect = { x0: number; y0: number; x1: number; y1: number };
export const AREA: Rect = { x0: 0, y0: 300, x1: 1600, y1: 740 };
/** No part with both x over 1460 and y under 412. */
export const GEAR_CORNER = { x: 1460, y: 412 } as const;
/** Exception (a): the gable opening of cabin_loft. */
export const BLUE_SKY: Rect = { x0: 750, y0: 220, x1: 778, y1: 327 };
/** Exception (b): above the roof, for upright phones. */
export const ROOF: Rect = { x0: 530, y0: 0, x1: 1070, y1: 110 };
export const MIN_BIRD_WIDTH = 35;

/** The gear in the 360 x 800 still: 48 px, 8 px from the top and right, 2 px lip (ui.css). */
export function gearOnBoard(): Rect {
  const f = coverFit(360, 800);
  const board = (sx: number, sy: number): [number, number] => [
    (sx - f.x) / f.scale,
    (sy - f.y) / f.scale,
  ];
  const [x0, y0] = board(360 - 8 - 48, 8);
  const [x1, y1] = board(360 - 8, 8 + 48 + 2);
  return { x0, y0, x1, y1 };
}

export const sceneOf = (file: string): string => file.replace(/\.hu$/, "");
const secondPartAllowed = (file: string, id: string): boolean =>
  (sceneOf(file) === "manor_gate" && id === "detail_steady_birds") ||
  (file === "wood_path" && id === "detail_bright_fog_break");
const isBirds = (id: string): boolean => /^detail_steady_(birds|sparrow)$/.test(id);

export function figuresOf(scene: string): { name: string; rect: Rect }[] {
  return Object.entries(PLACEMENTS[scene] ?? {}).map(([name, place]) => ({
    name,
    rect: figureRect(FIGURE_BOXES[name as keyof typeof FIGURE_BOXES] as Box, place as Placement),
  }));
}

const inside = (b: Rect, a: Rect): boolean =>
  b.x0 >= a.x0 && b.y0 >= a.y0 && b.x1 <= a.x1 && b.y1 <= a.y1;

const union = (boxes: Rect[]): Rect => ({
  x0: Math.min(...boxes.map((b) => b.x0)),
  y0: Math.min(...boxes.map((b) => b.y0)),
  x1: Math.max(...boxes.map((b) => b.x1)),
  y1: Math.max(...boxes.map((b) => b.y1)),
});

type Point = [number, number];
const STEPS = 64;
const NUMBERS = /-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g;

/** A point of a line, quadratic or cubic curve (de Casteljau). */
function bezier(points: Point[], t: number): Point {
  let p = points;
  while (p.length > 1) {
    p = p.slice(1).map((b, i): Point => {
      const a = p[i] as Point;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    });
  }
  return p[0] as Point;
}

/** Points along an SVG arc (the centre form of the SVG specification, F.6.5). */
function arc(from: Point, n: number[]): Point[] {
  const [rxIn = 0, ryIn = 0, deg = 0, large = 0, sweep = 0, x = 0, y = 0] = n;
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0) return [[x, y]];
  const phi = (deg * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const dx = (from[0] - x) / 2;
  const dy = (from[1] - y) / 2;
  const px = cos * dx + sin * dy;
  const py = -sin * dx + cos * dy;
  const grow = Math.sqrt(Math.max(1, (px * px) / (rx * rx) + (py * py) / (ry * ry)));
  rx *= grow;
  ry *= grow;
  const den = rx * rx * py * py + ry * ry * px * px;
  const num = Math.max(0, rx * rx * ry * ry - den);
  const k = (large === sweep ? -1 : 1) * Math.sqrt(den === 0 ? 0 : num / den);
  const cxp = (k * rx * py) / ry;
  const cyp = (-k * ry * px) / rx;
  const cx = cos * cxp - sin * cyp + (from[0] + x) / 2;
  const cy = sin * cxp + cos * cyp + (from[1] + y) / 2;
  const start = Math.atan2((py - cyp) / ry, (px - cxp) / rx);
  let turn = Math.atan2((-py - cyp) / ry, (-px - cxp) / rx) - start;
  if (sweep === 1 && turn < 0) turn += 2 * Math.PI;
  if (sweep === 0 && turn > 0) turn -= 2 * Math.PI;
  return Array.from({ length: STEPS + 1 }, (_, i): Point => {
    const a = start + (turn * i) / STEPS;
    const ex = rx * Math.cos(a);
    const ey = ry * Math.sin(a);
    return [cx + cos * ex - sin * ey, cy + sin * ex + cos * ey];
  });
}

const ARITY: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7 };

/** The points a path of absolute commands runs through; null for any other command. */
function pathPoints(d: string): Point[] | null {
  const out: Point[] = [];
  let at: Point = [0, 0];
  let start: Point = [0, 0];
  let control: { kind: "C" | "Q"; p: Point } | null = null;
  for (const m of d.matchAll(/([A-DF-Za-df-z])([^A-DF-Za-df-z]*)/g)) {
    const c = m[1] as string;
    if (c === "Z" || c === "z") {
      at = start;
      control = null;
      continue;
    }
    const size = ARITY[c];
    if (!size) return null;
    // The two flags of an arc may be written without a separator.
    const text = m[2] as string;
    const nums = c === "A" ? arcNumbers(text) : (text.match(NUMBERS) ?? []);
    const values = nums.map(Number);
    for (let i = 0; i + size <= values.length; i += size) {
      const n = values.slice(i, i + size);
      const end: Point =
        c === "H"
          ? [n[0] as number, at[1]]
          : c === "V"
            ? [at[0], n[0] as number]
            : [n[size - 2] as number, n[size - 1] as number];
      const mirrored = (kind: "C" | "Q"): Point =>
        control?.kind === kind ? [2 * at[0] - control.p[0], 2 * at[1] - control.p[1]] : at;
      let curve: Point[] | null = null;
      if (c === "C")
        curve = [at, [n[0] as number, n[1] as number], [n[2] as number, n[3] as number], end];
      else if (c === "S") curve = [at, mirrored("C"), [n[0] as number, n[1] as number], end];
      else if (c === "Q") curve = [at, [n[0] as number, n[1] as number], end];
      else if (c === "T") curve = [at, mirrored("Q"), end];
      control = null;
      if (curve) {
        const points = curve;
        for (let s = 0; s <= STEPS; s++) out.push(bezier(points, s / STEPS));
        const kind = curve.length === 4 ? "C" : "Q";
        control = { kind, p: curve[curve.length - 2] as Point };
      } else if (c === "A") out.push(at, ...arc(at, n));
      else out.push(end);
      if (c === "M" && i === 0) start = end;
      at = end;
    }
  }
  return out;
}

/** The numbers of arc segments: the fourth and fifth of every seven are one digit flags. */
function arcNumbers(text: string): string[] {
  const out: string[] = [];
  let rest = text;
  for (;;) {
    const flag = out.length % 7 === 3 || out.length % 7 === 4;
    const re = flag ? /^[\s,]*([01])/ : /^[\s,]*(-?(?:\d*\.\d+|\d+)(?:e-?\d+)?)/;
    const m = re.exec(rest);
    if (!m) return out;
    out.push(m[1] as string);
    rest = rest.slice(m[0].length);
  }
}

function geometry(e: El): Rect | null {
  const n = (k: string): number => Number(e.attrs[k] ?? 0);
  const centred = (rx: number, ry: number): Rect => ({
    x0: n("cx") - rx,
    y0: n("cy") - ry,
    x1: n("cx") + rx,
    y1: n("cy") + ry,
  });
  if (e.name === "rect")
    return { x0: n("x"), y0: n("y"), x1: n("x") + n("width"), y1: n("y") + n("height") };
  if (e.name === "circle") return centred(n("r"), n("r"));
  if (e.name === "ellipse") return centred(n("rx"), n("ry"));
  if (e.name !== "path") return null;
  const points = pathPoints(e.attrs["d"] ?? "");
  if (!points || points.length === 0) return null;
  return union(points.map(([x, y]) => ({ x0: x, y0: y, x1: x, y1: y })));
}

const CONTAINERS = ["g"];
type Shapes = { boxes: Rect[]; faults: string[] };

/** The painted boxes under an element (half the stroke width added), defs skipped. */
function shapes(el: El, stroke = "none", width = 1): Shapes {
  const out: Shapes = { boxes: [], faults: [] };
  if (el.name === "defs") return out;
  if (el.attrs["transform"] !== undefined) out.faults.push("transform on " + el.name);
  const paint = el.attrs["stroke"] ?? stroke;
  const size = Number(el.attrs["stroke-width"] ?? width);
  if (CONTAINERS.includes(el.name)) {
    for (const c of el.children) {
      const sub = shapes(c, paint, size);
      out.boxes.push(...sub.boxes);
      out.faults.push(...sub.faults);
    }
    return out;
  }
  const box = geometry(el);
  if (!box) {
    out.faults.push("cannot box " + el.name + " (absolute path commands, rect, circle, ellipse)");
    return out;
  }
  const pad = paint === "none" ? 0 : size / 2;
  out.boxes.push({ x0: box.x0 - pad, y0: box.y0 - pad, x1: box.x1 + pad, y1: box.y1 + pad });
  return out;
}

const show = (b: Rect): string =>
  "[x " +
  [b.x0, b.x1].map((v) => +v.toFixed(1)).join(" to ") +
  ", y " +
  [b.y0, b.y1].map((v) => +v.toFixed(1)).join(" to ") +
  "]";

function groupFaults(file: string, group: El): string[] {
  const id = group.attrs["id"] ?? "";
  const { boxes, faults } = shapes(group);
  if (boxes.length === 0) faults.push("no drawn shape");
  const figures = figuresOf(sceneOf(file));
  if (figures.length === 0) faults.push("no figures known for the scene " + sceneOf(file));
  const blue = file === "cabin_loft" && id === "detail_bright_blue_sky";
  const second = secondPartAllowed(file, id);
  let main = 0;
  for (const b of boxes) {
    const at = show(b);
    for (const f of figures)
      if (overlaps(b, f.rect)) faults.push("on the figure " + f.name + " " + at);
    if (blue) {
      if (!inside(b, BLUE_SKY)) faults.push("outside the blue sky box " + at);
    } else if (second && b.y1 <= AREA.y0) {
      if (!inside(b, ROOF)) faults.push("outside the roof box " + at);
      if (overlaps(b, gearOnBoard())) faults.push("under the gear at 360 x 800 " + at);
    } else {
      main++;
      if (!inside(b, AREA)) faults.push("outside the area " + at);
      if (b.x1 > GEAR_CORNER.x && b.y0 < GEAR_CORNER.y) faults.push("in the gear corner " + at);
    }
  }
  if (second && main === 0) faults.push("has no part inside the area");
  if (isBirds(id)) {
    for (const bird of group.children.filter((c) => c.name !== "defs")) {
      const own = shapes(bird).boxes;
      if (own.length === 0) continue;
      const box = union(own);
      if (box.x1 - box.x0 < MIN_BIRD_WIDTH) faults.push("bird too narrow " + show(box));
    }
  }
  return faults.map((f) => id + ": " + f);
}

/** Everything that breaks AC 6 in the hope details of one picture; empty when all is well. */
export function placementFaults(file: string, svg: string): string[] {
  return hopeGroups(svg).flatMap((g) => groupFaults(file, g));
}
