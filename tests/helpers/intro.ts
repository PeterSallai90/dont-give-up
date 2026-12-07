// Shared helpers for the #66 intro-still tests: lazy access to the tools that do not exist yet
// (so a missing tool fails a test with a clear message, not the whole run), SVG tree walking and
// the geometry the AC checks need. No canvas.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { all, parseSvg, type El } from "./svg-art";

export const rel = (p: string): string => fileURLToPath(new URL("../../" + p, import.meta.url));
export const read = (p: string): string => {
  if (!existsSync(rel(p)))
    throw new Error(`${p} does not exist yet (#66: the art and tools are not drawn yet)`);
  return readFileSync(rel(p), "utf8");
};
export const introDir = "src/assets/intro";
export const beatFile = (n: number): string => `beat_${n}.svg`;
export const beatSvg = (n: number): string => read(`${introDir}/${beatFile(n)}`);
export const BEATS = [1, 2, 3, 4, 5] as const;

export type Matrix = [number, number, number, number, number, number];
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Problem = { file: string; rule: string; where: string; message: string };
export type IntroSources = {
  cart: string;
  cartCamp: string;
  carter: string;
  mira: string;
  lili: string;
  dani: string;
  /** beat_3.svg text: the reference for the beat 4 horse size (AC 7); optional, the real runner passes it. */
  beat3?: string;
  /** beat_5.svg text: the reference place of the family figures in beats 3 and 4 (AC 20); optional, the real runner passes it. */
  beat5?: string;
};

// The import contract for the technical-artist (names are binding, see the test report).
export type LibApi = {
  parseTransform: (attr: string | undefined) => Matrix;
  flattenPath: (d: string, tolerance?: number) => [number, number][][];
  groupBox: (svg: string, id: string) => Box | null;
  overlapShare: (a: Box, b: Box) => number;
  strokeCoverage: (svg: string, id: string, box: Box, cell?: number) => number;
  /**
   * Round 8 (AC 20 c): the share (0 to 1) of group `idA` of `svgA` whose drawn area (fills and strokes of
   * the visible shapes, every transform applied, rasterised at `cell` units, default 2) lies on the drawn
   * area of group `idB` of `svgB` (the two files may differ). 0 when a group is missing or draws nothing.
   */
  drawnOverlapShare: (
    svgA: string,
    idA: string,
    svgB: string,
    idB: string,
    cell?: number,
  ) => number;
  leafSignatures: (svg: string, id: string) => string[];
};
export type RulesApi = {
  INTRO_FILES: readonly string[];
  INTRO_GROUPS: readonly string[];
  BEAT_GROUPS: Record<string, { required: readonly string[]; optional: readonly string[] }>;
  checkIntroDir: (fileNames: string[]) => Problem[];
  checkIntroBeat: (file: string, svg: string, src: IntroSources) => Problem[];
};
export type PaletteApi = { allowedHexes: (scope: string) => Set<string> };

async function load<T>(path: string, names: string[]): Promise<T> {
  const m = (await import(/* @vite-ignore */ rel(path))) as Record<string, unknown>;
  for (const n of names)
    if (m[n] === undefined) throw new Error(`${path} does not export ${n} yet (#66)`);
  return m as unknown as T;
}
export const lib = (): Promise<LibApi> =>
  load<LibApi>("tools/art/lib.ts", [
    "parseTransform",
    "flattenPath",
    "groupBox",
    "overlapShare",
    "strokeCoverage",
    "leafSignatures",
  ]);
/** lib.drawnOverlapShare, with a clear failure while the tool does not export it yet (round 8). */
export const drawnShare = (
  L: LibApi,
  svgA: string,
  idA: string,
  svgB: string,
  idB: string,
  cell?: number,
): number => {
  if (typeof L.drawnOverlapShare !== "function")
    throw new Error(
      "tools/art/lib.ts does not export drawnOverlapShare yet (#66 round 8, AC 20 c)",
    );
  return L.drawnOverlapShare(svgA, idA, svgB, idB, cell);
};
export const rules = (): Promise<RulesApi> =>
  load<RulesApi>("tools/art/intro-rules.ts", [
    "INTRO_FILES",
    "INTRO_GROUPS",
    "BEAT_GROUPS",
    "checkIntroDir",
    "checkIntroBeat",
  ]);
export const palette = (): Promise<PaletteApi> =>
  load<PaletteApi>("tools/art/palette.ts", ["allowedHexes"]);

export const sources = (): IntroSources => ({
  cart: read("src/assets/props/cart.svg"),
  cartCamp: read("src/assets/scenes/cart_camp.svg"),
  carter: read("src/assets/characters/carter.svg"),
  mira: read("src/assets/characters/mira.svg"),
  lili: read("src/assets/characters/lili.svg"),
  dani: read("src/assets/characters/dani.svg"),
});

export const find = (svg: string, id: string): El | undefined =>
  all(parseSvg(svg)).find((e) => e.attrs["id"] === id);
export const outer = (svg: string, id: string): string => {
  const e = find(svg, id);
  if (!e) throw new Error(`no element with id "${id}"`);
  return svg.slice(e.start, e.end);
};
export const topLevel = (svg: string): El[] => parseSvg(svg).children;
export const topIds = (svg: string): string[] =>
  topLevel(svg).flatMap((e) => (e.attrs["id"] ? [e.attrs["id"]] : []));
export const count = (svg: string, id: string): number =>
  all(parseSvg(svg)).filter((e) => e.attrs["id"] === id).length;
export const squash = (s: string): string => s.replace(/\s+/g, " ").trim();

export const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

/** Every element with the chain of its ancestors below the root (outermost first). */
export function withAncestors(svg: string): { el: El; chain: El[] }[] {
  const out: { el: El; chain: El[] }[] = [];
  const go = (e: El, chain: El[]): void => {
    for (const c of e.children) {
      out.push({ el: c, chain });
      go(c, [...chain, c]);
    }
  };
  go(parseSvg(svg), []);
  return out;
}

/** The box of one leaf element with every ancestor transform applied (through a probe group). */
export function leafBox(L: LibApi, svg: string, el: El, chain: El[]): Box | null {
  const open = chain
    .filter((c) => c !== el)
    .map((c) => (c.attrs["transform"] ? `<g transform="${c.attrs["transform"]}">` : "<g>"))
    .join("");
  const probe = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200">${open}<g id="probe">${svg.slice(el.start, el.end)}</g>${"</g>".repeat(chain.filter((c) => c !== el).length)}</svg>`;
  return L.groupBox(probe, "probe");
}

export const need = (L: LibApi, svg: string, id: string): Box => {
  const b = L.groupBox(svg, id);
  if (!b) throw new Error(`group "${id}" is missing or empty`);
  return b;
};
export const area = (b: Box): number => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
export const apply = (m: Matrix, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

/** Items of `have` that are not in `pool` (set membership). */
export const notIn = (have: string[], pool: string[]): string[] => {
  const p = new Set(pool);
  return have.filter((h) => !p.has(h));
};

/** Leaf signatures of every data-new wrapper below an id, so they can be set aside. */
export function dataNewSigs(
  L: LibApi,
  svg: string,
  id: string,
): { sigs: string[]; kinds: string[] } {
  const root = find(svg, id);
  if (!root) return { sigs: [], kinds: [] };
  const sigs: string[] = [];
  const kinds: string[] = [];
  const go = (e: El): void => {
    if (e.attrs["data-new"] !== undefined) {
      kinds.push(e.attrs["data-new"]);
      sigs.push(...L.leafSignatures(`<svg><g id="x">${svg.slice(e.start, e.end)}</g></svg>`, "x"));
      return;
    }
    e.children.forEach(go);
  };
  root.children.forEach(go);
  return { sigs, kinds };
}

/**
 * The share of a group's drawn stroke area that lies inside a box (AC 7: the loose harness straps
 * under the horse box). Built on lib.strokeCoverage so the tool needs no new export.
 */
export function drawnShareInside(L: LibApi, svg: string, id: string, inner: Box): number {
  const g = L.groupBox(svg, id);
  if (!g) return 0;
  const pad = 10;
  const whole: Box = { x0: g.x0 - pad, y0: g.y0 - pad, x1: g.x1 + pad, y1: g.y1 + pad };
  const total = L.strokeCoverage(svg, id, whole) * area(whole);
  if (total === 0) return 0;
  const cut: Box = {
    x0: Math.max(whole.x0, inner.x0),
    y0: Math.max(whole.y0, inner.y0),
    x1: Math.min(whole.x1, inner.x1),
    y1: Math.min(whole.y1, inner.y1),
  };
  if (cut.x1 <= cut.x0 || cut.y1 <= cut.y0) return 0;
  return (L.strokeCoverage(svg, id, cut) * area(cut)) / total;
}

// ---- AC 18 (beat 5 ground contact). The measure, as the tests apply it (contract for the tool):
// the leaves under the top-level `snow` group are the snow parts (transforms applied). A part at
// most FLAT_MAX_HEIGHT tall is a flat contact shape (shadow, snow bed); a taller one is a heap.
// Things: mira, lili, dani (group boxes) and every heap.
export const FLAT_MAX_HEIGHT = 14;
export type SnowPart = { id: string; box: Box };

export function snowParts(L: LibApi, svg: string): SnowPart[] {
  const out: SnowPart[] = [];
  let k = 0;
  for (const { el, chain } of withAncestors(svg)) {
    if (chain[0]?.attrs["id"] !== "snow" || !SHAPES.has(el.name)) continue;
    const box = leafBox(L, svg, el, chain);
    k++;
    if (box) out.push({ id: el.attrs["id"] ?? `snow leaf ${k}`, box });
  }
  return out;
}
export const isFlat = (p: SnowPart): boolean => p.box.y1 - p.box.y0 <= FLAT_MAX_HEIGHT;

/** Why a thing has no ground contact, or "" when it has one. */
export function contactGap(thing: Box, parts: SnowPart[], self?: SnowPart): string {
  const w = thing.x1 - thing.x0;
  const h = thing.y1 - thing.y0;
  const cx = (thing.x0 + thing.x1) / 2;
  for (const p of parts) {
    if (p === self) continue;
    const b = p.box;
    const bottomInside = b.y0 <= thing.y1 && thing.y1 <= b.y1;
    // (a) a contact shape: at least 70 percent of the width, centre within 20 percent, bottom edge inside
    const shapeOk =
      isFlat(p) &&
      b.x1 - b.x0 >= 0.7 * w &&
      Math.abs((b.x0 + b.x1) / 2 - cx) <= 0.2 * w &&
      bottomInside &&
      b.y1 >= thing.y1 - 0.15 * h;
    // (b) sunk at least 8 units into a bigger heap or drift
    const sunk =
      area(b) > area(thing) &&
      !isFlat(p) &&
      cx >= b.x0 &&
      cx <= b.x1 &&
      thing.y1 >= b.y0 + 8 &&
      thing.y1 <= b.y1;
    if (shapeOk || sunk) return "";
  }
  return "no contact shape under it and not sunk into a bigger heap";
}

// ---- Round 3 (owner answers of 2026-12-07). The measures below are the contract for the tool.
export const EPS = 0.01;
export const GROUND_TOL = 12; // AC 18: 1 percent of the board height
export const FIG_NAMES = ["mira", "lili", "dani"] as const;
export type Pt = [number, number];

export const unionBox = (bs: Box[]): Box | null =>
  bs.length === 0
    ? null
    : {
        x0: Math.min(...bs.map((b) => b.x0)),
        y0: Math.min(...bs.map((b) => b.y0)),
        x1: Math.max(...bs.map((b) => b.x1)),
        y1: Math.max(...bs.map((b) => b.y1)),
      };
export const footOf = (b: Box): Pt => [(b.x0 + b.x1) / 2, b.y1];
export const distBoxPt = (b: Box, p: Pt): number =>
  Math.hypot(Math.max(b.x0 - p[0], 0, p[0] - b.x1), Math.max(b.y0 - p[1], 0, p[1] - b.y1));

/** a after b (apply b first). */
export const mul = (a: Matrix, b: Matrix): Matrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];
/** The matrix of an element: every ancestor transform from the root down, then its own. */
export function chainMatrix(L: LibApi, chain: El[], el: El): Matrix {
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  for (const c of [...chain.filter((c) => c !== el), el])
    m = mul(m, L.parseTransform(c.attrs["transform"]));
  return m;
}

/**
 * AC 20 "the hanging tarp sheet": the transformed subgroup of the `tarp` group of the cart that has
 * no id (cart_camp.svg: the `g` with transform="rotate(16 650 880) translate(-50 0)", which the cart
 * transform undoes, so the sheet lies at raw x 356 to about 600). Its box is the union of all its
 * shapes with every transform applied.
 */
export function tarpSheetBox(L: LibApi, svg: string): Box | null {
  const tarp = find(svg, "tarp");
  const sheet = tarp?.children.find((c) => c.name === "g" && !c.attrs["id"]);
  if (!sheet) return null;
  const boxes: Box[] = [];
  for (const { el, chain } of withAncestors(svg)) {
    if (!SHAPES.has(el.name) || !chain.some((c) => c.start === sheet.start)) continue;
    const b = leafBox(L, svg, el, chain);
    if (b) boxes.push(b);
  }
  return unionBox(boxes);
}

/** AC 7: the hump's rock box = union of the path leaves of the group `rock` (not its shadow ellipse). */
export function rockBox(L: LibApi, sceneSvg: string): Box | null {
  const boxes: Box[] = [];
  for (const { el, chain } of withAncestors(sceneSvg)) {
    if (el.name !== "path" || !chain.some((c) => c.attrs["id"] === "rock")) continue;
    const b = leafBox(L, sceneSvg, el, chain);
    if (b) boxes.push(b);
  }
  return unionBox(boxes);
}

/** AC 7: R = the largest right edge of the cart_body box, the wheels box and the rock box. */
export function rightEdgeR(L: LibApi, svg: string, camp: string): number {
  const rock = rockBox(L, camp);
  if (!rock) throw new Error("no rock in cart_camp.svg");
  return Math.max(need(L, svg, "cart_body").x1, need(L, svg, "wheels").x1, rock.x1);
}

/** AC 18: the ground contact y of the cart's rear wheel = the lowest y of the transformed `wheels` group. */
export const groundY = (L: LibApi, svg: string): number => need(L, svg, "wheels").y1;

/** AC 18 (1): the bottom edge is within 12 of G, or the thing rests on a bed or heap whose own bottom is. */
export function groundGap(thing: Box, parts: SnowPart[], G: number, self?: SnowPart): string {
  if (Math.abs(thing.y1 - G) <= GROUND_TOL) return "";
  const beds = parts.filter((p) => Math.abs(p.box.y1 - G) <= GROUND_TOL);
  return contactGap(thing, beds, self) === ""
    ? ""
    : `bottom edge ${thing.y1.toFixed(1)} is more than 12 from the ground line ${G.toFixed(1)} and rests on no bed that is`;
}

/**
 * AC 19 / 21 / 22: John's hand shapes = the leaves filled with carter.svg's skin tone #C68B5E that
 * sit under `carter` inside a `carter_arm_left` or `carter_arm_right` group or a data-new wrapper
 * whose kind names an arm or a hand (the head keeps the same tone and is not a hand).
 */
export function handBoxes(L: LibApi, svg: string): { where: string; box: Box }[] {
  const out: { where: string; box: Box }[] = [];
  for (const { el, chain } of withAncestors(svg)) {
    if (!SHAPES.has(el.name) || !/^#c68b5e$/i.test(el.attrs["fill"] ?? "")) continue;
    if (!chain.some((c) => c.attrs["id"] === "carter")) continue;
    const arm = chain.find(
      (c) =>
        c.attrs["id"] === "carter_arm_left" ||
        c.attrs["id"] === "carter_arm_right" ||
        /arm|hand/.test(c.attrs["data-new"] ?? ""),
    );
    if (!arm) continue;
    const box = leafBox(L, svg, el, chain);
    if (box) out.push({ where: arm.attrs["id"] ?? arm.attrs["data-new"] ?? "arm", box });
  }
  return out;
}

/** AC 21: the strokes of the top-level `reins` group: start and end of each, transforms applied. */
export function reinStrokes(
  L: LibApi,
  svg: string,
): { id: string; start: Pt; end: Pt; hexes: string[] }[] {
  const out: { id: string; start: Pt; end: Pt; hexes: string[] }[] = [];
  for (const { el, chain } of withAncestors(svg)) {
    if (chain.length !== 1 || chain[0]?.attrs["id"] !== "reins" || !SHAPES.has(el.name)) continue;
    const lines = L.flattenPath(el.attrs["d"] ?? "").filter((l) => l.length > 0);
    const first = lines[0]?.[0];
    const lastLine = lines[lines.length - 1];
    const last = lastLine?.[lastLine.length - 1];
    if (!first || !last) continue;
    const m = chainMatrix(L, chain, el);
    out.push({
      id: el.attrs["id"] ?? "",
      start: apply(m, first[0], first[1]),
      end: apply(m, last[0], last[1]),
      hexes: [el.attrs["stroke"], el.attrs["fill"]].flatMap((v) =>
        v && /^#[0-9a-f]{6}$/i.test(v) ? [v.toUpperCase()] : [],
      ),
    });
  }
  return out;
}

/** AC 19: sample points on the outline of the cart body = the filled leaf paths of `cart_body`, transforms applied. */
export function cartBodyOutline(L: LibApi, svg: string): Pt[] {
  const pts: Pt[] = [];
  for (const { el, chain } of withAncestors(svg)) {
    if (el.name !== "path" || !chain.some((c) => c.attrs["id"] === "cart_body")) continue;
    const fill = el.attrs["fill"] ?? "";
    if (fill === "" || fill === "none") continue;
    const m = chainMatrix(L, chain, el);
    for (const line of L.flattenPath(el.attrs["d"] ?? ""))
      for (let i = 0; i < line.length; i++) {
        const a = line[i];
        const b = line[i + 1] ?? a;
        if (!a || !b) continue;
        const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
        for (let s = 0; s <= steps; s++)
          pts.push(
            apply(m, a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps),
          );
      }
  }
  return pts;
}
