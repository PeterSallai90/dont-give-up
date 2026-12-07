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
};

// The import contract for the technical-artist (names are binding, see the test report).
export type LibApi = {
  parseTransform: (attr: string | undefined) => Matrix;
  flattenPath: (d: string, tolerance?: number) => [number, number][][];
  groupBox: (svg: string, id: string) => Box | null;
  overlapShare: (a: Box, b: Box) => number;
  strokeCoverage: (svg: string, id: string, box: Box, cell?: number) => number;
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
      (self === undefined || isFlat(p)) &&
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
