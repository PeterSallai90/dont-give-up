// The intro-still rules of #66 (ADR 0007): pure checks on the five foreground layer files
// src/assets/intro/beat_1.svg to beat_5.svg, used by the Vitest checks and by tools/art/intro.ts
// (--check). Every problem names the file, the rule ("AC n" of #66) and the offending element id,
// path or colour. No I/O here; the caller passes the file text and the source files.
import {
  darkerShade,
  extractHexes,
  findById,
  groupBox,
  drawnOverlapShare,
  gzipBytes,
  hexToRgb,
  leafSignature,
  applyMatrix,
  flattenPath,
  nodeMatrix,
  overlapShare,
  parseSvgTree,
  parseTransform,
  relativeLuminance,
  shapeBox,
  strokeCoverage,
  svgNodes,
  type ArtNode,
  type Box,
  type Matrix,
} from "./lib";
import { allowedHexes, BLEAK_SET } from "./palette";

export type Problem = { file: string; rule: string; where: string; message: string };
/** The source files the beats copy from (text). */
export type IntroSources = {
  cart: string;
  cartCamp: string;
  carter: string;
  mira: string;
  lili: string;
  dani: string;
  /** beat_3.svg text: the reference for the beat 4 horse and John sizes (AC 7); the runner passes it. */
  beat3?: string;
  /** beat_5.svg text: the reference place of the family in beats 3 and 4 (AC 20); the runner passes it. */
  beat5?: string;
};

export const INTRO_FILES: readonly string[] = Object.freeze(
  [1, 2, 3, 4, 5].map((n) => `beat_${n}.svg`),
);

/** The fixed top-level group set (ADR 0007): one meaning in every file. */
export const INTRO_GROUPS: readonly string[] = Object.freeze([
  "snow",
  "reins",
  "rock_sliver",
  "wolves",
  "harness",
  "horse",
  "cart",
  "cart_front",
  "carter",
  "mira",
  "lili",
  "dani",
  "stars",
]);

const grp = (
  required: string[],
  optional: string[],
): { required: readonly string[]; optional: readonly string[] } =>
  Object.freeze({ required: Object.freeze(required), optional: Object.freeze(optional) });

/** Required and optional top-level groups per beat (the table in tools/art/README.md). */
export const BEAT_GROUPS: Readonly<
  Record<string, { required: readonly string[]; optional: readonly string[] }>
> = Object.freeze({
  "beat_1.svg": grp(
    ["reins", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    ["snow", "cart_front"],
  ),
  "beat_2.svg": grp(
    ["reins", "rock_sliver", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    ["snow", "cart_front"],
  ),
  "beat_3.svg": grp(
    ["wolves", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    ["snow", "cart_front"],
  ),
  "beat_4.svg": grp(
    ["wolves", "harness", "horse", "cart", "carter", "mira", "lili", "dani"],
    ["snow", "cart_front"],
  ),
  "beat_5.svg": grp(["mira", "lili", "dani", "stars"], ["snow"]),
});

/** The numbers of the acceptance criteria (#66 AC 4, 6, 7, 9, 11), in board units. */
export const LIMITS = Object.freeze({
  gzipBytes: 150 * 1024,
  boardShare: 0.95,
  wolf: Object.freeze({
    minHeight: 100,
    maxHeight: 144,
    stripX0: 1056,
    stripX1: 1138,
    /** beat 4 (round 5): the strip starts at x 904 and every wolf ends at least 40 left of John */
    beat4StripX0: 904,
    beat4JohnGap: 40,
    visibleX0: 462,
    visibleX1: 1138,
    minTop: 240,
    feetY0: 600,
    feetY1: 700,
    minFootDistance: 300,
    maxOverlap: 0.25,
    widenedCartBodyX1: 1068,
    maxPackOverlap: 0.5,
    maxLuminance: 0.35,
    count: [2, 3] as const,
  }),
  core: Object.freeze({ x0: 530, x1: 1070, maxTop: 800 }),
  /** AC 18: a snow-group leaf at most this tall is a flat contact shape (shadow, snow bed); a taller one is a heap. */
  contact: Object.freeze({
    flatMaxHeight: 14,
    minWidth: 0.7,
    maxCentreOff: 0.2,
    lowShare: 0.15,
    minSunk: 8,
  }),
  visible916: Object.freeze({ x0: 462, x1: 1138 }),
  horseX0Beats1to3: 1060,
  horseTopBeat3: 600,
  beat4: Object.freeze({
    /** the horse box starts between R and R + 25 (R: right edge of cart_body, wheels and the rock) */
    horseAheadOfR: 25,
    hoofY0: 640,
    hoofY1: 880,
    boardX1: 1600,
    /** the horse and John are at least this share of their beat 3 boxes, in width and in height */
    shareOfBeat3: 1,
    /** John's box lies over the horse box by at least this share of his own area */
    riderOnHorse: 0.5,
    maxStrapsUnderHorse: 0.25,
  }),
  /** AC 18 (1): the bottom edge is within this of the ground line G (the rear wheel's contact) */
  groundTol: 12,
  /** AC 20: the family in beats 3 and 4 against beat 5 (the place); (c) is the drawn overlap with the cart, 0 */
  family: Object.freeze({ sameY: 12, sameX: 24, foot: 12 }),
  /** AC 19: no hand end of John within this of the cart_body outline in beat 3 */
  handToCart: 4,
  /** AC 21: rein starts near the head, apart, ends at a hand */
  reins: Object.freeze({ startNear: 12, minApart: 8, endNear: 6 }),
  cart: Object.freeze({
    beat1X: [-60, -30] as const,
    beat1TarpX0: 496,
    beat2Deg: [20, 25] as const,
    beat2Dx: [40, 60] as const,
    hub: Object.freeze({ x: 962, y: 790, r: 71.8 }),
    rockX: [905, 1075] as const,
    rockTop: 788,
    wheelOnRock: 20,
  }),
});

const FIGURES = ["mira", "lili", "dani"] as const;
/**
 * Rounding slack for the AC 7 box limits, in board units: transforms written with two decimals and
 * float noise put a box edge a few thousandths off (559.996 for a top at 560); far below one pixel.
 */
const EPS = 0.01;
const PREFIXED = ["mira", "lili", "dani", "carter", "horse"] as const;
const CART_GROUPS = new Set(["cart", "cart_front"]);
const FORBIDDEN = ["#000000", "#D62828", "#F77F00", "#B25B00"];
const BANNED_ELEMENTS = new Set([
  "filter",
  "mask",
  "image",
  "text",
  "tspan",
  "textPath",
  "foreignObject",
  "use",
  "style",
  "script",
  "font",
  "font-face",
]);
const SHAPES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);
const MUFFLER = "#BF7340";
const RUST = [BLEAK_SET["rust"] ?? "#9A4B3C", darkerShade(BLEAK_SET["rust"] ?? "#9A4B3C")].map(
  (h) => h.toUpperCase(),
);
const PIVOT = /^-?[\d.]+[ ,]+-?[\d.]+$/;

/** Old John's muffler in the stills: carter.svg's #F77F00 and #B25B00 become muffler_muted and its shade. */
export function muteMuffler(s: string): string {
  return s.replace(/#F77F00/gi, MUFFLER).replace(/#B25B00/gi, darkerShade(MUFFLER).toUpperCase());
}

/** The colour scope of a top-level group (AC 3). */
export function scopeOf(id: string): Set<string> {
  if (id === "carter") return allowedHexes("carter_stills");
  if ((FIGURES as readonly string[]).includes(id)) return allowedHexes("worn");
  if (id === "stars") return new Set([...allowedHexes("base"), ...allowedHexes("worn")]);
  return allowedHexes("base");
}

/** AC 1: the directory holds exactly beat_1.svg to beat_5.svg. */
export function checkIntroDir(fileNames: string[]): Problem[] {
  const out: Problem[] = [];
  for (const f of fileNames)
    if (!INTRO_FILES.includes(f))
      out.push({
        file: f,
        rule: "AC 1",
        where: f,
        message: `${f} is not one of beat_1.svg to beat_5.svg (exact, lower-case names)`,
      });
  for (const f of INTRO_FILES)
    if (!fileNames.includes(f))
      out.push({ file: f, rule: "AC 1", where: f, message: `${f} is missing` });
  return out;
}

const leafNodes = (el: ArtNode): ArtNode[] =>
  el.name !== "g" && el.children.length === 0 ? [el] : el.children.flatMap(leafNodes);
const insideLook = (el: ArtNode, re: RegExp): boolean => {
  for (let e: ArtNode | null = el.parent; e; e = e.parent)
    if (re.test(e.attrs["id"] ?? "")) return true;
  return false;
};
const sigOf = (svg: string, el: ArtNode): string => leafSignature(svg.slice(el.start, el.end));
const idOf = (e: ArtNode): string => e.attrs["id"] ?? e.name;

/**
 * The family pools of a source file (AC 12): worn (every leaf outside the gaunt and mended groups,
 * with how often it is drawn there) and the gaunt or mended-only leaves. A beat may use each worn
 * leaf at most as often as the source draws it (a sub-multiset): a copy is a new shape.
 */
export function familyPools(src: string): { worn: Map<string, number>; other: Set<string> } {
  const root = parseSvgTree(src);
  const worn = new Map<string, number>();
  const otherAll: string[] = [];
  for (const l of leafNodes(root)) {
    const s = sigOf(src, l);
    if (insideLook(l, /^look_(gaunt|mended)_/)) otherAll.push(s);
    else worn.set(s, (worn.get(s) ?? 0) + 1);
  }
  return { worn, other: new Set(otherAll.filter((s) => !worn.has(s))) };
}

/** Leaves of `own` beyond what the pool allows (each pool entry used at most its count). */
function overPool(
  svg: string,
  own: ArtNode[],
  pool: Map<string, number>,
): { missing: ArtNode[]; extra: ArtNode[] } {
  const left = new Map(pool);
  const missing: ArtNode[] = [];
  const extra: ArtNode[] = [];
  for (const l of own) {
    const s = sigOf(svg, l);
    const k = left.get(s);
    if (k === undefined) missing.push(l);
    else if (k <= 0) extra.push(l);
    else left.set(s, k - 1);
  }
  return { missing, extra };
}

/** Leaves of a figure outside any data-new wrapper, and the data-new wrappers. */
export function figureLeaves(svg: string, fig: ArtNode): { own: ArtNode[]; fresh: ArtNode[] } {
  const own: ArtNode[] = [];
  const fresh: ArtNode[] = [];
  const go = (e: ArtNode): void => {
    if (e.attrs["data-new"] !== undefined) {
      fresh.push(e);
      return;
    }
    if (e.name !== "g" && e.children.length === 0) {
      own.push(e);
      return;
    }
    e.children.forEach(go);
  };
  fig.children.forEach(go);
  return { own, fresh };
}

const fmt = (b: Box | null): string =>
  b
    ? `x ${b.x0.toFixed(0)} to ${b.x1.toFixed(0)}, y ${b.y0.toFixed(0)} to ${b.y1.toFixed(0)}`
    : "none";

/** The cart's foot point (AC 6): centre x of the cart_body box, lowest y of the wheels box. */
export function cartFoot(svg: string): [number, number] | null {
  const cb = groupBox(svg, "cart_body");
  const wh = groupBox(svg, "wheels");
  return cb && wh ? [(cb.x0 + cb.x1) / 2, wh.y1] : null;
}

/** Every problem of one beat file (AC 1 to 4, 6, 7, 9, 11 to 13); empty when it passes. */
export function checkIntroBeat(file: string, svg: string, src: IntroSources): Problem[] {
  const out: Problem[] = [];
  const add = (rule: string, where: string, message: string): void => {
    out.push({ file, rule, where, message: `${file}: ${message}` });
  };
  const n = Number(/^beat_(\d)\.svg$/.exec(file)?.[1] ?? 0);
  if (!INTRO_FILES.includes(file)) add("AC 1", file, "is not one of beat_1.svg to beat_5.svg");
  const tree = parseSvgTree(svg);
  const root = tree.children.find((c) => c.name === "svg");
  if (!root) {
    add("AC 1", file, "has no <svg> root element");
    return out;
  }
  const all = svgNodes(root);
  const byId = (id: string): ArtNode | undefined => all.find((e) => e.attrs["id"] === id);

  // AC 1: viewBox and root id
  if ((root.attrs["viewBox"] ?? "").trim().replace(/[\s,]+/g, " ") !== "0 0 1600 1200")
    add("AC 1", "viewBox", `viewBox is "${root.attrs["viewBox"] ?? ""}", not "0 0 1600 1200"`);
  const want = file.replace(/\.svg$/i, "");
  if (root.attrs["id"] !== want)
    add(
      "AC 1",
      root.attrs["id"] ?? "(no id)",
      `root id is "${root.attrs["id"] ?? ""}", not "${want}"`,
    );

  // AC 2: the group set
  const table = BEAT_GROUPS[file] ?? { required: [], optional: [] };
  const allowed = new Set([...table.required, ...table.optional]);
  const top = root.children;
  const topIds: string[] = [];
  for (const g of top) {
    const id = g.attrs["id"];
    if (g.name !== "g" || !id) {
      add(
        "AC 2",
        id ?? g.name,
        `top-level <${g.name}> ${id ?? "without id"}: only named groups of the fixed set`,
      );
      continue;
    }
    topIds.push(id);
    if (id === "family")
      add("AC 2", id, "a combined family group: mira, lili and dani are separate groups");
    else if (!INTRO_GROUPS.includes(id))
      add("AC 2", id, `top-level group "${id}" is not in the fixed set`);
    else if (!allowed.has(id)) add("AC 2", id, `group "${id}" does not belong in this beat`);
  }
  for (const r of table.required)
    if (!topIds.includes(r)) add("AC 2", r, `required group "${r}" is missing`);
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const e of all) {
    const id = e.attrs["id"];
    if (!id) continue;
    if (seen.has(id)) dup.add(id);
    seen.add(id);
  }
  for (const d of dup) add("AC 2", d, `duplicate id "${d}"`);
  for (const e of all) {
    const id = idOf(e);
    if (BANNED_ELEMENTS.has(e.name))
      add("AC 2", id, `<${e.name}> element "${id}" is not allowed (no filter, mask, image, text)`);
    const style = e.attrs["style"] ?? "";
    if (/mix-blend-mode|isolation\s*:/.test(style) || e.attrs["mix-blend-mode"] !== undefined)
      add("AC 2", id, `"${id}" uses a blend mode (mix-blend-mode)`);
    if (e.attrs["display"] === "none" || /display\s*:\s*none/.test(style))
      add("AC 2", id, `"${id}" is hidden (display none): the whole file is the still`);
    if (e.attrs["visibility"] !== undefined || /visibility\s*:/.test(style))
      add("AC 2", id, `"${id}" sets visibility`);
    if (/^look_/.test(e.attrs["id"] ?? ""))
      add("AC 2", id, `look id "${id}": the stills carry no look groups`);
    if (e.attrs["filter"] !== undefined || e.attrs["mask"] !== undefined)
      add("AC 2", id, `"${id}" references a filter or mask`);
    if (SHAPES.has(e.name)) {
      const b = shapeBox(e);
      if (
        b &&
        (b.x1 - b.x0) / 1600 >= LIMITS.boardShare &&
        (b.y1 - b.y0) / 1200 >= LIMITS.boardShare
      )
        add("AC 2", id, `"${id}" covers the board (${fmt(b)}): a layer has no backdrop`);
    }
  }
  for (const fig of PREFIXED) {
    const g = byId(fig);
    if (!g) continue;
    for (const e of svgNodes(g).slice(1)) {
      const id = e.attrs["id"];
      if (id && !id.startsWith(fig + "_"))
        add("AC 2", id, `id "${id}" inside ${fig} must start with "${fig}_"`);
    }
  }
  const pivotOf = (id: string, must: boolean): void => {
    const e = byId(id);
    if (!e) return;
    if (!PIVOT.test(e.attrs["data-pivot"] ?? "") && must)
      add("AC 2", id, `"${id}" needs a data-pivot "x y"`);
  };
  if (n >= 1 && n <= 4) pivotOf("horse_head", true);
  if (n === 5) pivotOf("stars", true);

  // AC 3: colours
  for (const h of extractHexes(svg).filter((x) => FORBIDDEN.includes(x)))
    add(
      "AC 3",
      h,
      `colour ${h} is not allowed in any beat (no black, no #D62828, no #F77F00 or #B25B00)`,
    );
  const rustGroups: string[] = [];
  for (const g of top) {
    const id = g.attrs["id"] ?? "";
    if (!INTRO_GROUPS.includes(id)) continue;
    const text = svg.slice(g.start, g.end);
    const hexes = extractHexes(text);
    const ok = scopeOf(id);
    for (const h of hexes)
      if (!ok.has(h) && !FORBIDDEN.includes(h))
        add("AC 3", `${id} ${h}`, `${h} in "${id}" is outside its colour scope`);
    if (!CART_GROUPS.has(id) && hexes.some((h) => RUST.includes(h))) rustGroups.push(id);
  }
  for (const id of rustGroups) {
    if (["horse", "wolves", "snow"].includes(id))
      add("AC 3", id, `the rust accent in "${id}": horse, wolves and snow use none`);
    else if (id !== "harness")
      add("AC 3", id, `the rust accent in "${id}": outside the cart only the harness carries it`);
  }
  if (rustGroups.length > 1)
    add(
      "AC 3",
      rustGroups.join(" "),
      `the rust accent in more than one group outside the cart: ${rustGroups.join(", ")}`,
    );

  // AC 4: size
  const gz = gzipBytes(svg);
  if (gz >= LIMITS.gzipBytes) add("AC 4", file, `gzip ${gz} B is over the 150 KB budget`);

  // AC 6: the wolves
  const wolvesG = byId("wolves");
  if (wolvesG && (n === 3 || n === 4)) {
    const W = LIMITS.wolf;
    const kids = wolvesG.children;
    if (kids.length < W.count[0] || kids.length > W.count[1])
      add("AC 6", "wolves", `a pack is 2 or 3 wolves, found ${kids.length}`);
    for (const k of kids)
      if (!/^wolf_[123]$/.test(k.attrs["id"] ?? ""))
        add("AC 6", idOf(k), `"${idOf(k)}" in wolves: only wolf_1 to wolf_3`);
    for (const h of extractHexes(svg.slice(wolvesG.start, wolvesG.end))) {
      const lum = relativeLuminance(...hexToRgb(h));
      if (lum >= W.maxLuminance)
        add(
          "AC 6",
          `wolves ${h}`,
          `${h} in the wolves is too light for a flat silhouette (an eye or a tooth)`,
        );
    }
    const foot = cartFoot(svg);
    const boxes: [string, Box][] = [];
    for (const k of kids) {
      const id = k.attrs["id"] ?? "";
      if (!id) continue;
      const b = groupBox(svg, id);
      if (!b) {
        add("AC 6", id, `"${id}" draws nothing`);
        continue;
      }
      boxes.push([id, b]);
      const h = b.y1 - b.y0;
      if (h > W.maxHeight || h < W.minHeight)
        add(
          "AC 6",
          id,
          `${id} is ${h.toFixed(0)} units tall, not ${W.minHeight} to ${W.maxHeight}`,
        );
      const sx0 = n === 4 ? W.beat4StripX0 : W.stripX0;
      if (b.x0 < sx0 || b.x1 > W.stripX1)
        add("AC 6", id, `${id} (${fmt(b)}) is outside the strip x ${sx0} to ${W.stripX1}`);
      if (n === 4) {
        // round 5: the pack comes out of the trees behind John, 40 units clear of him, and never
        // touches him or the horse
        const j = groupBox(svg, "carter");
        if (j && b.x1 > j.x0 - W.beat4JohnGap + EPS)
          add(
            "AC 6",
            id,
            `${id} ends at x ${b.x1.toFixed(1)}, less than ${W.beat4JohnGap} units left of John (x ${j.x0.toFixed(1)})`,
          );
        for (const other of ["horse", "carter"]) {
          const o = groupBox(svg, other);
          if (o && overlapShare(b, o) > 0)
            add("AC 6", id, `${id} overlaps ${other}: in beat 4 the pack never touches it`);
        }
      }
      // (iii) far from the family: no overlap, 300 units foot to foot
      for (const fig of FIGURES) {
        const fb = groupBox(svg, fig);
        if (!fb) continue;
        if (overlapShare(b, fb) > 0)
          add("AC 6", id, `${id} overlaps ${fig} (the pack never touches the family)`);
        const d = Math.hypot((b.x0 + b.x1) / 2 - (fb.x0 + fb.x1) / 2, b.y1 - fb.y1);
        if (d < W.minFootDistance)
          add(
            "AC 6",
            id,
            `${id} foot is ${d.toFixed(0)} units from ${fig}'s foot, under ${W.minFootDistance}`,
          );
      }
      if (b.y0 < W.minTop) add("AC 6", id, `${id} top ${b.y0.toFixed(0)} is above y ${W.minTop}`);
      if (b.y1 < W.feetY0 || b.y1 > W.feetY1)
        add("AC 6", id, `${id} feet at y ${b.y1.toFixed(0)}, not in y ${W.feetY0} to ${W.feetY1}`);
      if (foot) {
        const d = Math.hypot((b.x0 + b.x1) / 2 - foot[0], b.y1 - foot[1]);
        if (d < W.minFootDistance)
          add(
            "AC 6",
            id,
            `${id} foot distance ${d.toFixed(0)} to the cart foot (${foot.map((v) => v.toFixed(0)).join(", ")}) is under ${W.minFootDistance}`,
          );
      }
      for (const other of ["horse", "carter", "cart_body", "tarp", "trunk"]) {
        const o = groupBox(svg, other);
        if (o && overlapShare(b, o) > W.maxOverlap)
          add(
            "AC 6",
            id,
            `${id} overlaps ${other} by ${(overlapShare(b, o) * 100).toFixed(0)} percent (at most 25)`,
          );
      }
      const cb = groupBox(svg, "cart_body");
      if (cb) {
        const wide = { ...cb, x1: Math.max(cb.x1, W.widenedCartBodyX1) };
        if (overlapShare(b, wide) > W.maxOverlap)
          add(
            "AC 6",
            id,
            `${id} overlaps the widened cart_body by ${(overlapShare(b, wide) * 100).toFixed(0)} percent`,
          );
      }
      const sc = strokeCoverage(svg, "shafts", b);
      if (sc > W.maxOverlap)
        add("AC 6", id, `${id} lies on the shaft strokes by ${(sc * 100).toFixed(0)} percent`);
    }
    for (const [ia, a] of boxes)
      for (const [ib, b] of boxes) {
        if (ia >= ib) continue;
        const small =
          (a.x1 - a.x0) * (a.y1 - a.y0) <= (b.x1 - b.x0) * (b.y1 - b.y0) ? [a, b] : [b, a];
        const s = overlapShare(small[0] as Box, small[1] as Box);
        if (s > W.maxPackOverlap)
          add(
            "AC 6",
            `${ia} ${ib}`,
            `${ia} and ${ib} overlap by ${(s * 100).toFixed(0)} percent of the smaller`,
          );
      }
  } else if (wolvesG || all.some((e) => /^wolf/.test(e.attrs["id"] ?? ""))) {
    add("AC 6", "wolves", "wolves appear only in beats 3 and 4");
  }

  // AC 7 (round 5): beat 4, the horse and John ahead of the shafts, at least their beat 3 size
  if (n === 4) {
    const B = LIMITS.beat4;
    const h = groupBox(svg, "horse");
    const j = groupBox(svg, "carter");
    const r = rightEdgeR(svg, src);
    if (h && r !== null) {
      if (h.x0 < r - EPS || h.x0 > r + B.horseAheadOfR + EPS)
        add(
          "AC 7",
          "horse",
          `horse starts at x ${h.x0.toFixed(1)}, not between R ${r.toFixed(1)} and R + ${B.horseAheadOfR} (ahead of the shafts)`,
        );
    }
    if (h) {
      const boxes: [string, Box | null][] = [
        ["cart_body", groupBox(svg, "cart_body")],
        ["wheels", groupBox(svg, "wheels")],
        ["tarp", groupBox(svg, "tarp")],
        ["trunk", groupBox(svg, "trunk")],
        ["rock", rockBox(src.cartCamp)],
      ];
      for (const [id, o] of boxes)
        if (o && overlapShare(h, o) > 0)
          add("AC 7", "horse", `horse overlaps ${id} (${fmt(o)}): it stands ahead of the cart`);
      if (h.x1 > B.boardX1 + EPS)
        add("AC 7", "horse", `horse leaves the board (x ${h.x1.toFixed(0)})`);
      if (h.y1 < B.hoofY0 - EPS || h.y1 > B.hoofY1 + EPS)
        add(
          "AC 7",
          "horse",
          `horse hooves at y ${h.y1.toFixed(0)}, not on the road (y 640 to 880)`,
        );
    }
    const ref = src.beat3;
    for (const [id, b] of [
      ["horse", h],
      ["carter", j],
    ] as const) {
      const b3 = ref ? groupBox(ref, id) : null;
      if (!b || !b3) continue;
      const [w, hh, w3, hh3] = [b.x1 - b.x0, b.y1 - b.y0, b3.x1 - b3.x0, b3.y1 - b3.y0];
      if (w < B.shareOfBeat3 * w3 - EPS || hh < B.shareOfBeat3 * hh3 - EPS)
        add(
          "AC 7",
          id,
          `${id} is ${w.toFixed(0)} x ${hh.toFixed(0)}, smaller than in beat 3 (${w3.toFixed(0)} x ${hh3.toFixed(0)})`,
        );
    }
    if (j && h && overlapShare(j, h) < B.riderOnHorse - EPS)
      add(
        "AC 7",
        "carter",
        `carter lies ${(overlapShare(j, h) * 100).toFixed(0)} percent over the horse box, at least 50 (he rides it)`,
      );
    const straps = h ? drawnShare(svg, "harness", h) : 0;
    if (straps > B.maxStrapsUnderHorse)
      add(
        "AC 7",
        "harness",
        `${(straps * 100).toFixed(0)} percent of the loose straps lie under the horse box (at most 25)`,
      );
  }

  // AC 9: a, a2, a3
  for (const id of ["carter", "mira", "lili", "dani", "trunk"]) {
    // beat 4: John rides ahead of the shafts and is measured by AC 7; the trunk is not required
    if (n === 4 && (id === "trunk" || id === "carter")) continue;
    const b = groupBox(svg, id);
    if (!b) continue;
    // beats 3 to 5: the family lies beside the cart, anywhere in the 9:16 visible band
    const wide = n >= 3 && (FIGURES as readonly string[]).includes(id);
    const x0 = wide ? LIMITS.visible916.x0 : LIMITS.core.x0;
    const x1 = wide ? LIMITS.visible916.x1 : LIMITS.core.x1;
    if (b.x0 < x0 || b.x1 > x1 || b.y0 >= LIMITS.core.maxTop)
      add("AC 9", id, `${id} (${fmt(b)}) must lie in x ${x0} to ${x1} and start above y 800`);
  }
  for (const id of ["cart_body", "tarp"]) {
    const b = id === "tarp" && (n === 3 || n === 4) ? cartSvgTarpBox(svg, src) : groupBox(svg, id);
    if (b && (b.x0 < LIMITS.visible916.x0 || b.x1 > LIMITS.visible916.x1))
      add("AC 9", id, `${id} (${fmt(b)}) must lie in x 462 to 1138`);
  }
  if (n >= 1 && n <= 3) {
    const h = groupBox(svg, "horse");
    if (h && h.x0 > LIMITS.horseX0Beats1to3)
      add("AC 9", "horse", `horse starts at x ${h.x0.toFixed(0)}, after 1060`);
    if (h && n === 3 && h.y0 < LIMITS.horseTopBeat3)
      add("AC 9", "horse", `horse top at y ${h.y0.toFixed(0)}, above 600`);
  }

  // AC 11: the cart
  checkCart(svg, n, src, all, byId, add);

  // AC 12: the family is the worn look
  for (const fig of FIGURES) {
    const g = byId(fig);
    if (!g) continue;
    const pools = familyPools(src[fig]);
    const { own, fresh } = figureLeaves(svg, g);
    const { missing, extra } = overPool(svg, own, pools.worn);
    for (const l of missing) {
      const s = sigOf(svg, l);
      if (pools.other.has(s))
        add("AC 12", `${fig} ${idOf(l)}`, `${fig}: a gaunt or mended path (${s.slice(0, 60)})`);
      else
        add(
          "AC 12",
          `${fig} ${idOf(l)}`,
          `${fig}: a path that is not a worn path of ${fig}.svg (new shapes go in data-new): ${s.slice(0, 60)}`,
        );
    }
    for (const l of extra)
      add(
        "AC 12",
        `${fig} ${idOf(l)}`,
        `${fig}: a worn path drawn more often than in ${fig}.svg (a copy is a new shape, use data-new): ${sigOf(svg, l).slice(0, 60)}`,
      );
    for (const f of fresh)
      if (!(f.attrs["data-new"] ?? "").trim())
        add("AC 12", fig, `${fig}: a data-new wrapper without a name`);
  }

  // AC 13: old John
  const john = byId("carter");
  if (john) {
    const pool = new Map<string, number>();
    for (const l of leafNodes(parseSvgTree(src.carter))) {
      const s = muteMuffler(sigOf(src.carter, l));
      pool.set(s, (pool.get(s) ?? 0) + 1);
    }
    const { own, fresh } = figureLeaves(svg, john);
    const { missing, extra } = overPool(svg, own, pool);
    for (const l of [...missing, ...extra])
      add(
        "AC 13",
        `carter ${idOf(l)}`,
        `carter: a path that is not carter.svg's with the muted muffler, or one drawn twice (new faces and hands go in data-new): ${sigOf(svg, l).slice(0, 60)}`,
      );
    // AC 19 / AC 22: new arm shapes are allowed in beats 1 and 3 only; faces and hands everywhere
    const armOk = n === 1 || n === 3;
    for (const f of fresh) {
      const k = f.attrs["data-new"] ?? "";
      const ok = armOk
        ? /face|eye|mouth|hand|arm/.test(k)
        : /face|eye|mouth|hand/.test(k) && !/arm/.test(k);
      if (!ok)
        add(
          "AC 13",
          `carter ${k}`,
          `carter: data-new "${k}" is for faces and hands only (new arms in beats 1 and 3)`,
        );
    }
  }

  // AC 18: beats 3 to 5 stand on the ground, on the ground line G of the cart's rear wheel
  if (n >= 3 && n <= 5) {
    const parts = snowParts(svg);
    const G = groundY(n === 5 ? src.cartCamp : svg);
    for (const id of FIGURES) {
      const b = groupBox(svg, id);
      if (!b) continue;
      const gap = contactGap(b, parts);
      if (gap) add("AC 18", id, `${id} (${fmt(b)}) floats: ${gap}`);
      const line = G === null ? "" : groundGap(b, parts, G);
      if (line) add("AC 18", id, `${id}: ${line}`);
    }
    for (const p of parts) {
      if (isFlat(p)) continue;
      const gap = contactGap(p.box, parts, p);
      if (gap) add("AC 18", p.id, `heap ${p.id} (${fmt(p.box)}) floats: ${gap}`);
      const line = G === null ? "" : groundGap(p.box, parts, G, p);
      if (line) add("AC 18", p.id, `heap ${p.id}: ${line}`);
    }
  }

  // AC 19: beat 3, no hand end of John on the cart body
  if (n === 3) {
    const outline = cartBodyOutline(tree);
    for (const h of handBoxes(tree)) {
      let d = Infinity;
      for (const p of outline) d = Math.min(d, distBoxPt(h.box, p));
      if (d <= LIMITS.handToCart)
        add(
          "AC 19",
          `carter ${h.where}`,
          `carter: a hand (${h.where}) lies ${d.toFixed(1)} units from the cart_body outline (frozen, no hand on the cart)`,
        );
    }
  }

  // AC 20: the family lies in beats 3 and 4 where it wakes in beat 5, beside the cart (beat 5 too)
  if (n === 3 || n === 4) checkFamily(svg, tree, src, add);
  if (n === 5)
    for (const fig of FIGURES) checkFrontOfCart(svg, tree, src.cartCamp, fig, false, add);

  // AC 21 / AC 22: beats 1 and 2, two reins from the horse's head to John's two hands
  if (n === 1 || n === 2) checkReins(svg, tree, add);
  return out;
}

/** AC 20 for beats 3 and 4. */
function checkFamily(
  svg: string,
  tree: ArtNode,
  src: IntroSources,
  add: (rule: string, where: string, message: string) => void,
): void {
  const F = LIMITS.family;
  for (const fig of FIGURES) {
    const b = groupBox(svg, fig);
    if (!b) {
      add(
        "AC 20",
        fig,
        `${fig} is missing: the family lies in beats 3 and 4 where it wakes in beat 5`,
      );
      continue;
    }
    // (b) same place as in beat 5
    const r = src.beat5 ? groupBox(src.beat5, fig) : null;
    if (r) {
      const dy = Math.abs(b.y1 - r.y1);
      const dx = Math.abs((b.x0 + b.x1) / 2 - (r.x0 + r.x1) / 2);
      if (dy > F.sameY + EPS || dx > F.sameX + EPS)
        add(
          "AC 20",
          fig,
          `${fig} is ${dx.toFixed(1)} units in x and ${dy.toFixed(1)} in y from its beat 5 place (at most 24 and 12)`,
        );
    }
    // (c) in front of the cart, not under it
    checkFrontOfCart(svg, tree, svg, fig, true, add);
    // (d) no closed-eye face, no injury shape
    const srcTree = parseSvgTree(src[fig]);
    const openEl = findById(srcTree, "eyes_open");
    const closedEl = findById(srcTree, "eyes_closed");
    const open = new Set(openEl ? leafNodes(openEl).map((l) => sigOf(src[fig], l)) : []);
    const closed = new Set(
      (closedEl ? leafNodes(closedEl).map((l) => sigOf(src[fig], l)) : []).filter(
        (s) => !open.has(s),
      ),
    );
    const g = findById(tree, fig);
    if (g) {
      const { own, fresh } = figureLeaves(svg, g);
      if (own.some((l) => closed.has(sigOf(svg, l))))
        add("AC 20", fig, `${fig} shows a closed-eye face (stunned, not unconscious)`);
      for (const f of fresh)
        if (
          /closed|shut|sleep|tear|blood|wound|bump|dirt|limp|bent/.test(f.attrs["data-new"] ?? "")
        )
          add(
            "AC 20",
            `${fig} ${f.attrs["data-new"] ?? ""}`,
            `${fig}: data-new "${f.attrs["data-new"] ?? ""}" is not allowed (no injury, no closed eyes)`,
          );
    }
    // (f) John, the horse and the wolves keep off the family
    for (const other of ["carter", "horse", "wolves"]) {
      const o = groupBox(svg, other);
      if (o && overlapShare(b, o) > 0)
        add("AC 20", `${other} ${fig}`, `${other} overlaps ${fig} (0 percent)`);
    }
  }
}

/** The cart groups of AC 20 (c) (the tarp includes its hanging sheet). */
export const FRONT_CART_GROUPS: readonly string[] = Object.freeze([
  "cart_body",
  "wheels",
  "tarp",
  "trunk",
]);

/**
 * AC 20 (c): figure `fig` (in `svg`) lies in front of the cart, not under it. The cart is the one of
 * `cartSvg` (the beat file in beats 3 and 4, cart_camp.svg in beat 5).
 * (i) paint order (only when `paint`, beats 3 and 4): the figure starts after the end of every cart group;
 * (ii) 0 percent drawn overlap with the tarp (overlap with cart_body, wheels and trunk is allowed);
 * (iii) the foot point (bottom centre of the box) is at or below the wheels' lowest y minus 12;
 * (iv) the figure box touches or overlaps a box of cart_body, wheels, tarp or trunk.
 */
function checkFrontOfCart(
  svg: string,
  tree: ArtNode,
  cartSvg: string,
  fig: string,
  paint: boolean,
  add: (rule: string, where: string, message: string) => void,
): void {
  const el = findById(tree, fig);
  const b = groupBox(svg, fig);
  if (!el || !b) return;
  if (paint)
    for (const grp of FRONT_CART_GROUPS) {
      const c = findById(tree, grp);
      if (c && el.start < c.end)
        add(
          "AC 20",
          fig,
          `${fig} is painted before the end of the cart's ${grp}: the family is painted after every cart group (in front of the cart)`,
        );
    }
  const s = drawnOverlapShare(svg, fig, cartSvg, "tarp");
  if (s > 0)
    add(
      "AC 20",
      fig,
      `${fig}: ${(s * 100).toFixed(1)} percent of its drawn shapes lie on the cart's tarp (0 percent: in front of the cart, not under it)`,
    );
  const wheels = groupBox(cartSvg, "wheels");
  if (wheels && b.y1 < wheels.y1 - LIMITS.family.foot - EPS)
    add(
      "AC 20",
      fig,
      `${fig}: the foot point y ${b.y1.toFixed(1)} lies above the wheels' lowest y ${wheels.y1.toFixed(1)} minus ${LIMITS.family.foot} (behind the cart, not in front of it)`,
    );
  const touches = FRONT_CART_GROUPS.some((grp) => {
    const c = groupBox(cartSvg, grp);
    return !!c && b.x0 <= c.x1 && b.x1 >= c.x0 && b.y0 <= c.y1 && b.y1 >= c.y0;
  });
  if (!touches)
    add(
      "AC 20",
      fig,
      `${fig}: its box does not touch the box of ${FRONT_CART_GROUPS.join(", ")} (the family lies at the cart)`,
    );
}

/** AC 21 / AC 22 for beats 1 and 2. */
function checkReins(
  svg: string,
  tree: ArtNode,
  add: (rule: string, where: string, message: string) => void,
): void {
  const K = LIMITS.reins;
  const reins = reinStrokes(tree);
  if (!findById(tree, "reins")) return; // AC 2 names the missing group
  if (reins.length !== 2)
    add("AC 21", "reins", `reins holds ${reins.length} strokes: exactly two (near and far side)`);
  const head = groupBox(svg, "horse_head");
  const hands = handBoxes(tree);
  const luggage = ["trunk", "tag"].flatMap((id) => {
    const b = groupBox(svg, id);
    return b ? [[id, b] as const] : [];
  });
  const used = new Set<number>();
  for (const r of reins) {
    const where = `reins ${r.id}`;
    if (head && distBoxPt(head, r.start) > K.startNear)
      add(
        "AC 21",
        where,
        `${r.id} starts ${distBoxPt(head, r.start).toFixed(0)} units from the horse's head (at most 12)`,
      );
    let best = -1;
    let bestD = Infinity;
    hands.forEach((h, i) => {
      const d = distBoxPt(h.box, r.end);
      if (d < bestD && !used.has(i)) {
        bestD = d;
        best = i;
      }
    });
    if (bestD > K.endNear)
      add(
        "AC 21",
        where,
        `${r.id} ends ${bestD.toFixed(0)} units from a free hand of John (at most 6, one rein per hand)`,
      );
    else used.add(best);
    for (const [id, b] of luggage)
      for (const p of [r.start, r.end])
        if (distBoxPt(b, p) <= 0)
          add("AC 21", where, `${r.id} has an end in the ${id} box (no rein to the luggage)`);
    for (const hx of r.hexes)
      if (RUST.includes(hx) || !allowedHexes("base").has(hx))
        add("AC 21", where, `${r.id} uses ${hx}: reins are bleak-set tones, not the rust accent`);
  }
  if (reins.length === 2) {
    const [p, q] = reins as [Rein, Rein];
    if (Math.hypot(p.start[0] - q.start[0], p.start[1] - q.start[1]) < K.minApart)
      add(
        "AC 21",
        "reins",
        "the two reins start on the same side of the head (at least 8 units apart)",
      );
  }
  // AC 21 (d): nothing in the harness runs from the horse to the luggage, whatever its shape. An open
  // stroke (line, polyline, open path) fails with an end in the trunk or tag box; a closed shape (rect,
  // circle, ellipse, polygon, a path closed with Z) fails with any drawn overlap with the trunk or tag.
  const harness = findById(tree, "harness");
  for (const el of harness ? svgNodes(harness).filter((e) => SHAPES.has(e.name)) : []) {
    const open = strapEnds(el);
    if (open)
      for (const [id, box] of luggage)
        for (const p of open)
          if (distBoxPt(box, p) <= 0)
            add(
              "AC 21",
              "harness",
              `a harness <${el.name}> ends in the ${id} box (no strap from the horse to the luggage)`,
            );
    if (!open)
      for (const [id] of luggage) {
        const share = drawnOverlapShare(strapSvg(svg, el), STRAP_ID, svg, id);
        if (share > 0)
          add(
            "AC 21",
            "harness",
            `a harness <${el.name}> is drawn over the ${id} (${(share * 100).toFixed(1)} percent; no strap to the luggage)`,
          );
      }
  }
}

const STRAP_ID = "__harness_strap";
/** One harness shape alone on the board (its ancestors' transforms applied), for a drawn-overlap test. */
function strapSvg(svg: string, el: ArtNode): string {
  const m = el.parent ? nodeMatrix(el.parent) : ([1, 0, 0, 1, 0, 0] as Matrix);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200"><g id="' +
    STRAP_ID +
    '" transform="matrix(' +
    m.join(" ") +
    ')">' +
    svg.slice(el.start, el.end) +
    "</g></svg>"
  );
}
/** The board end points of an open harness stroke (line, polyline, open path); null for a closed shape. */
function strapEnds(el: ArtNode): Pt[] | null {
  const m = nodeMatrix(el);
  const num = (k: string): number => Number(el.attrs[k] ?? 0);
  if (el.name === "line")
    return [applyMatrix(m, num("x1"), num("y1")), applyMatrix(m, num("x2"), num("y2"))];
  if (el.name === "polyline") {
    const v = (el.attrs["points"] ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (v.length < 4) return [];
    return [
      applyMatrix(m, v[0] as number, v[1] as number),
      applyMatrix(m, v[v.length - 2] as number, v[v.length - 1] as number),
    ];
  }
  if (el.name === "path" && !/z\s*$/i.test((el.attrs["d"] ?? "").trim())) return pathEnds(el);
  return null;
}

type Pt = [number, number];
type Rein = { id: string; start: Pt; end: Pt; hexes: string[] };
const distBoxPt = (b: Box, p: Pt): number =>
  Math.hypot(Math.max(b.x0 - p[0], 0, p[0] - b.x1), Math.max(b.y0 - p[1], 0, p[1] - b.y1));
/** The board start and end point of a path (first point of its first subpath, last of its last). */
function pathEnds(el: ArtNode): Pt[] {
  const lines = flattenPath(el.attrs["d"] ?? "").filter((l) => l.length > 0);
  const first = lines[0]?.[0];
  const lastLine = lines[lines.length - 1];
  const last = lastLine?.[lastLine.length - 1];
  if (!first || !last) return [];
  const m = nodeMatrix(el);
  return [applyMatrix(m, first[0], first[1]), applyMatrix(m, last[0], last[1])];
}
/** AC 21: the strokes directly in the top-level reins group, ends on the board. */
export function reinStrokes(tree: ArtNode): Rein[] {
  const reins = findById(tree, "reins");
  const out: Rein[] = [];
  for (const el of reins?.children ?? []) {
    if (!SHAPES.has(el.name)) continue;
    const [start, end] = pathEnds(el);
    if (!start || !end) continue;
    out.push({
      id: el.attrs["id"] ?? "",
      start,
      end,
      hexes: [el.attrs["stroke"], el.attrs["fill"]].flatMap((v) =>
        v && /^#[0-9a-f]{6}$/i.test(v) ? [v.toUpperCase()] : [],
      ),
    });
  }
  return out;
}
/**
 * AC 19, 21, 22: John's hands = the shapes filled with carter.svg's skin tone #C68B5E under carter,
 * inside carter_arm_left, carter_arm_right or a data-new wrapper whose kind names an arm or hand.
 */
export function handBoxes(tree: ArtNode): { where: string; box: Box }[] {
  const john = findById(tree, "carter");
  const out: { where: string; box: Box }[] = [];
  for (const el of john ? svgNodes(john) : []) {
    if (!SHAPES.has(el.name) || !/^#c68b5e$/i.test(el.attrs["fill"] ?? "")) continue;
    let arm: ArtNode | null = null;
    for (let p = el.parent; p && p !== john; p = p.parent)
      if (
        p.attrs["id"] === "carter_arm_left" ||
        p.attrs["id"] === "carter_arm_right" ||
        /arm|hand/.test(p.attrs["data-new"] ?? "")
      ) {
        arm = p;
        break;
      }
    if (!arm) continue;
    const box = shapeBox(el);
    if (box) out.push({ where: arm.attrs["id"] ?? arm.attrs["data-new"] ?? "arm", box });
  }
  return out;
}
/** AC 19: points every 2 units on the outline of the filled paths of cart_body, on the board. */
export function cartBodyOutline(tree: ArtNode): Pt[] {
  const body = findById(tree, "cart_body");
  const pts: Pt[] = [];
  for (const el of body ? svgNodes(body) : []) {
    if (el.name !== "path") continue;
    const fill = el.attrs["fill"] ?? "";
    if (fill === "" || fill === "none") continue;
    const m = nodeMatrix(el);
    for (const line of flattenPath(el.attrs["d"] ?? ""))
      for (let i = 0; i < line.length; i++) {
        const a = line[i] as Pt;
        const b = (line[i + 1] ?? a) as Pt;
        const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
        for (let s = 0; s <= steps; s++)
          pts.push(
            applyMatrix(m, a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps),
          );
      }
  }
  return pts;
}
/** AC 20: the hanging tarp sheet = the unnamed subgroup of the cart's tarp (cart_camp), all shapes. */
export function tarpSheetBox(tree: ArtNode): Box | null {
  const tarp = findById(tree, "tarp");
  const sheet = tarp?.children.find((c) => c.name === "g" && !c.attrs["id"]);
  if (!sheet) return null;
  return unionOf(
    svgNodes(sheet)
      .filter((e) => SHAPES.has(e.name))
      .map(shapeBox),
  );
}
/** AC 7: the hump's rock box = the path leaves of the group rock of cart_camp.svg (not its shadow). */
export function rockBox(camp: string): Box | null {
  const rock = findById(parseSvgTree(camp), "rock");
  return unionOf((rock ? svgNodes(rock) : []).filter((e) => e.name === "path").map(shapeBox));
}
/** AC 7: R = the largest right edge of the cart_body box, the wheels box and the rock box. */
export function rightEdgeR(svg: string, src: IntroSources): number | null {
  const xs = [groupBox(svg, "cart_body"), groupBox(svg, "wheels"), rockBox(src.cartCamp)].flatMap(
    (b) => (b ? [b.x1] : []),
  );
  return xs.length ? Math.max(...xs) : null;
}
/** AC 18: the ground line G = the lowest y of the transformed wheels group. */
export function groundY(svg: string): number | null {
  return groupBox(svg, "wheels")?.y1 ?? null;
}
/** AC 18 (1): "" when the bottom edge is within 12 of G or the thing rests on a bed or heap that is. */
export function groundGap(thing: Box, parts: SnowPart[], G: number, self?: SnowPart): string {
  const T = LIMITS.groundTol;
  if (Math.abs(thing.y1 - G) <= T) return "";
  const beds = parts.filter((p) => Math.abs(p.box.y1 - G) <= T);
  return contactGap(thing, beds, self) === ""
    ? ""
    : `bottom edge ${thing.y1.toFixed(1)} is more than ${T} from the ground line ${G.toFixed(1)} and rests on no bed or heap that is`;
}
const unionOf = (bs: (Box | null)[]): Box | null => {
  let box: Box | null = null;
  for (const b of bs)
    if (b)
      box = box
        ? {
            x0: Math.min(box.x0, b.x0),
            y0: Math.min(box.y0, b.y0),
            x1: Math.max(box.x1, b.x1),
            y1: Math.max(box.y1, b.y1),
          }
        : b;
  return box;
};

/**
 * The share of a group's drawn stroke area that lies inside a box (AC 7: the loose harness straps
 * under the horse box), measured with strokeCoverage on the group box padded by 10.
 */
export function drawnShare(svg: string, id: string, inner: Box): number {
  const g = groupBox(svg, id);
  if (!g) return 0;
  const whole: Box = { x0: g.x0 - 10, y0: g.y0 - 10, x1: g.x1 + 10, y1: g.y1 + 10 };
  const area = (b: Box): number => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
  const total = strokeCoverage(svg, id, whole) * area(whole);
  if (total === 0) return 0;
  const cut: Box = {
    x0: Math.max(whole.x0, inner.x0),
    y0: Math.max(whole.y0, inner.y0),
    x1: Math.min(whole.x1, inner.x1),
    y1: Math.min(whole.y1, inner.y1),
  };
  if (cut.x1 <= cut.x0 || cut.y1 <= cut.y0) return 0;
  return (strokeCoverage(svg, id, cut) * area(cut)) / total;
}

/** AC 18: one shape of the top-level snow group with its board box (transforms and stroke applied). */
export type SnowPart = { id: string; box: Box };
/** Every shape under the top-level snow group; unnamed ones are "snow leaf k" in document order. */
export function snowParts(svg: string): SnowPart[] {
  const root = parseSvgTree(svg).children.find((c) => c.name === "svg");
  const snow = root?.children.find((c) => c.attrs["id"] === "snow");
  if (!snow) return [];
  const out: SnowPart[] = [];
  let k = 0;
  for (const el of svgNodes(snow)) {
    if (el === snow || !SHAPES.has(el.name)) continue;
    k++;
    const box = shapeBox(el);
    if (box) out.push({ id: el.attrs["id"] ?? `snow leaf ${k}`, box });
  }
  return out;
}
/** A snow part at most 14 units tall is a flat contact shape; a taller one is a heap. */
export const isFlat = (p: SnowPart): boolean => p.box.y1 - p.box.y0 <= LIMITS.contact.flatMaxHeight;

/**
 * Why a thing (a figure box, or a heap when self is given) has no ground contact, or "" when it has
 * one: (a) a contact shape (for a heap: a flat one) at least 70 percent of its width, centre x within
 * 20 percent of its width, its bottom edge inside the shape and the shape reaching its lowest 15
 * percent; or (b) sunk at least 8 units into a bigger heap.
 */
export function contactGap(thing: Box, parts: SnowPart[], self?: SnowPart): string {
  const K = LIMITS.contact;
  const w = thing.x1 - thing.x0;
  const h = thing.y1 - thing.y0;
  const cx = (thing.x0 + thing.x1) / 2;
  const area = (b: Box): number => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
  for (const p of parts) {
    if (p === self) continue;
    const b = p.box;
    const bottomInside = b.y0 <= thing.y1 && thing.y1 <= b.y1;
    // (a) a flat contact shape, for figures and heaps alike (code review of 2026-12-07)
    const shapeOk =
      isFlat(p) &&
      b.x1 - b.x0 >= K.minWidth * w &&
      Math.abs((b.x0 + b.x1) / 2 - cx) <= K.maxCentreOff * w &&
      bottomInside &&
      b.y1 >= thing.y1 - K.lowShare * h;
    const sunk =
      area(b) > area(thing) &&
      !isFlat(p) &&
      cx >= b.x0 &&
      cx <= b.x1 &&
      thing.y1 >= b.y0 + K.minSunk &&
      thing.y1 <= b.y1;
    if (shapeOk || sunk) return "";
  }
  return "no contact shape under it and not sunk into a bigger heap";
}

/**
 * Beats 3 and 4 copy cart_camp's whole cart (AC 11), whose tarp adds a sheet hanging down the far
 * side that cart.svg lacks (the approved #65 drawing, reaching x 356). AC 9 (a2) measures the
 * cart.svg tarp there: the tarp leaves that cart.svg also draws, with the cart transform.
 */
export function cartSvgTarpBox(svg: string, src: IntroSources): Box | null {
  const tree = parseSvgTree(svg);
  const tarp = findById(tree, "tarp");
  const srcTarp = findById(parseSvgTree(src.cart), "tarp");
  if (!tarp || !srcTarp) return null;
  const keep = new Set(leafNodes(srcTarp).map((l) => sigOf(src.cart, l)));
  let box: Box | null = null;
  for (const l of leafNodes(tarp)) {
    if (!keep.has(sigOf(svg, l))) continue;
    const b = shapeBox(l);
    if (b)
      box = box
        ? {
            x0: Math.min(box.x0, b.x0),
            y0: Math.min(box.y0, b.y0),
            x1: Math.max(box.x1, b.x1),
            y1: Math.max(box.y1, b.y1),
          }
        : b;
  }
  return box;
}

function checkCart(
  svg: string,
  n: number,
  src: IntroSources,
  all: ArtNode[],
  byId: (id: string) => ArtNode | undefined,
  add: (rule: string, where: string, message: string) => void,
): void {
  const cart = byId("cart");
  if (!cart || n === 5) return;
  if (n === 3 || n === 4) {
    const campTree = parseSvgTree(src.cartCamp);
    const camp = findById(campTree, "cart");
    const squash = (s: string): string => s.replace(/\s+/g, " ").trim();
    if (!camp) {
      add("AC 11", "cart", "cart_camp.svg has no cart group");
      return;
    }
    if (
      squash(svg.slice(cart.start, cart.end)) !== squash(src.cartCamp.slice(camp.start, camp.end))
    ) {
      const mine = leafNodes(cart).map((l) => sigOf(svg, l));
      const theirs = new Set(leafNodes(camp).map((l) => sigOf(src.cartCamp, l)));
      const diff = mine.find((s) => !theirs.has(s));
      add(
        "AC 11",
        diff ? `cart ${diff.slice(0, 60)}` : "cart",
        cart.attrs["transform"] !== camp.attrs["transform"]
          ? `the cart transform "${cart.attrs["transform"] ?? ""}" is not cart_camp's "${camp.attrs["transform"] ?? ""}"`
          : `the cart group is not the cart group of cart_camp.svg (copied unchanged)${diff ? ": " + diff.slice(0, 60) : ""}`,
      );
    }
    if (byId("cart_front"))
      add("AC 11", "cart_front", "beats 3 and 4 copy the cart_camp cart whole: no cart_front");
    return;
  }
  // beats 1 and 2: the cart.svg children, whole, in cart or cart_front, with the cart transform
  const srcTree = parseSvgTree(src.cart);
  const srcCart = findById(srcTree, "cart");
  const ids = (srcCart?.children ?? []).flatMap((c) => (c.attrs["id"] ? [c.attrs["id"]] : []));
  const front = byId("cart_front");
  const sigs = (text: string, el: ArtNode | undefined): string[] =>
    el ? leafNodes(el).map((l) => sigOf(text, l)) : [];
  for (const id of ids) {
    const found = all.filter((e) => e.attrs["id"] === id);
    if (found.length !== 1) {
      add("AC 11", id, `cart part "${id}" appears ${found.length} times, once expected`);
      continue;
    }
    const el = found[0] as ArtNode;
    let p = el.parent;
    while (p && !CART_GROUPS.has(p.attrs["id"] ?? "")) p = p.parent;
    if (!p) add("AC 11", id, `cart part "${id}" is outside cart and cart_front`);
    const a = sigs(svg, el);
    const b = sigs(src.cart, findById(srcTree, id));
    if (a.length !== b.length || a.some((s, i) => s !== b[i]))
      add("AC 11", id, `cart part "${id}" is not cart.svg's (same paths, transform only)`);
  }
  const m = parseTransform(cart.attrs["transform"]);
  if (front) {
    const f = parseTransform(front.attrs["transform"]);
    if (
      f.some((v, i) => Math.abs(v - (m[i] ?? 0)) > 1e-6) ||
      front.attrs["data-pivot"] !== cart.attrs["data-pivot"]
    )
      add("AC 11", "cart_front", "cart_front must carry the cart's transform and pivot");
  }
  const C = LIMITS.cart;
  if (n === 1) {
    if (
      m[0] !== 1 ||
      m[1] !== 0 ||
      m[2] !== 0 ||
      m[3] !== 1 ||
      m[5] !== 0 ||
      m[4] < C.beat1X[0] ||
      m[4] > C.beat1X[1]
    )
      add(
        "AC 11",
        "cart",
        `beat 1 cart transform must be a translate with x in -60 to -30 (got "${cart.attrs["transform"] ?? ""}")`,
      );
    const tarp = groupBox(svg, "tarp");
    if (tarp && tarp.x0 < C.beat1TarpX0)
      add("AC 11", "tarp", `tarp starts at x ${tarp.x0.toFixed(0)}, before 496`);
  }
  if (n === 2) {
    const deg = (-Math.atan2(m[1], m[0]) * 180) / Math.PI;
    if (deg < C.beat2Deg[0] || deg > C.beat2Deg[1] || Math.abs(Math.hypot(m[0], m[1]) - 1) > 1e-3)
      add(
        "AC 11",
        "cart",
        `beat 2 cart must rotate 20 to 25 degrees counter-clockwise without scale (got ${deg.toFixed(1)})`,
      );
    if (!PIVOT.test(cart.attrs["data-pivot"] ?? ""))
      add("AC 11", "cart", "beat 2 cart needs its rotation pivot in data-pivot");
    const hx = m[0] * C.hub.x + m[2] * C.hub.y + m[4];
    const hy = m[1] * C.hub.x + m[3] * C.hub.y + m[5];
    if (hx < C.rockX[0] || hx > C.rockX[1])
      add("AC 11", "wheels", `front hub at x ${hx.toFixed(0)}, not on the rock (x 905 to 1075)`);
    if (Math.abs(hy + C.hub.r - C.rockTop) > C.wheelOnRock)
      add(
        "AC 11",
        "wheels",
        `lowest front-wheel point at y ${(hy + C.hub.r).toFixed(0)}, not within 20 of the rock top 788`,
      );
  }
  // own transforms inside the cart: only shafts and lantern (beat 2 also tarp, trunk, tag, rope)
  const own = new Set(
    n === 1 ? ["shafts", "lantern"] : ["shafts", "lantern", "tarp", "trunk", "tag", "rope"],
  );
  const idSet = new Set(ids);
  for (const e of all) {
    if (!e.attrs["transform"] || CART_GROUPS.has(e.attrs["id"] ?? "")) continue;
    let inCart = false;
    let nearest = "";
    for (let p = e.parent; p; p = p.parent) {
      const pid = p.attrs["id"] ?? "";
      if (!nearest && idSet.has(pid)) nearest = pid;
      if (CART_GROUPS.has(pid)) inCart = true;
    }
    if (inCart && !own.has(nearest))
      add(
        "AC 11",
        nearest || idOf(e),
        `a transform inside "${nearest || idOf(e)}": only the cart transform`,
      );
  }
}

/** Numbers for the pull request report: group boxes, wolf distances and overlaps, data-new list. */
export function introReport(file: string, svg: string): string[] {
  const lines: string[] = [];
  const root = parseSvgTree(svg).children.find((c) => c.name === "svg");
  if (!root) return lines;
  const ids = root.children.map((c) => c.attrs["id"] ?? c.name);
  lines.push(`${file}: groups ${ids.join(", ")}; gzip ${gzipBytes(svg)} B; raw ${svg.length} B`);
  for (const id of [...ids, "cart_body", "tarp", "trunk", "wheels", "horse_head"]) {
    const b = groupBox(svg, id);
    if (b) lines.push(`  ${id.padEnd(12)} ${fmt(b)}`);
  }
  const foot = cartFoot(svg);
  if (foot) lines.push(`  cart foot point (${foot[0].toFixed(0)}, ${foot[1].toFixed(0)})`);
  const wolves = findById(parseSvgTree(svg), "wolves");
  for (const w of wolves?.children ?? []) {
    const id = w.attrs["id"] ?? "";
    const b = groupBox(svg, id);
    if (!b || !foot) continue;
    const d = Math.hypot((b.x0 + b.x1) / 2 - foot[0], b.y1 - foot[1]);
    const ov = ["horse", "carter", "cart_body", "tarp", "trunk"]
      .map((o) => {
        const ob = groupBox(svg, o);
        return ob ? `${o} ${(overlapShare(b, ob) * 100).toFixed(0)}` : "";
      })
      .filter(Boolean)
      .join(", ");
    lines.push(
      `  ${id}: height ${(b.y1 - b.y0).toFixed(0)}, foot distance ${d.toFixed(0)}, overlap % ${ov}, shaft strokes ${(strokeCoverage(svg, "shafts", b) * 100).toFixed(0)}`,
    );
  }
  for (const e of svgNodes(root).filter((x) => x.attrs["data-new"] !== undefined)) {
    let fig = "";
    for (let p = e.parent; p; p = p.parent) if (p.parent?.name === "svg") fig = p.attrs["id"] ?? "";
    lines.push(`  data-new: ${fig} ${e.attrs["data-new"]}`);
  }
  return lines;
}

export type { Box, Matrix };
