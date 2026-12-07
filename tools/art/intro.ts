// Generates the five intro still layers of #66 (ADR 0007): src/assets/intro/beat_1.svg to
// beat_5.svg, transparent foreground layers on the 1600 x 1200 board, composed by #19 over
// wood_road (beats 1 to 4) and cart_camp (beat 5).
//
// Usage: npx tsx tools/art/intro.ts            writes the five files
//        npx tsx tools/art/intro.ts --check    checks the files on disk (tools/art/intro-rules.ts) and
//                                               prints the report: group boxes, wolf foot distances
//                                               and overlaps, gzip sizes and the data-new list; exit 1
//                                               on any problem
//
// Reused art is copied, never redrawn (AC 11 to 13): the cart.svg children (beats 1 and 2), the
// whole cart group of cart_camp.svg (beats 3 and 4), carter.svg (muffler muted) and the worn look
// of mira.svg, lili.svg and dani.svg (only the look_worn_* content and the shared parts; no gaunt
// or mended content, no look ids). Poses are transforms on the part groups and on wrapper groups.
// A shape the sources lack (an O mouth, a tongue, a dazed mouth) sits in <g data-new="...">.
// The horse, harness, wolves, snow, rock sliver and stars are drawn here, colours only from
// palette.ts. Edit this script and re-run; a change in a source file is one re-run.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyMatrix,
  darkerShade,
  findById,
  drawnMask,
  groupBox,
  parseSvgTree,
  parseTransform,
  type ArtNode,
  type Box,
  type Matrix,
} from "./lib";
import { BLEAK_SET, CHARACTER_SET } from "./palette";
import {
  checkIntroBeat,
  checkIntroDir,
  INTRO_FILES,
  introReport,
  muteMuffler,
  type IntroSources,
} from "./intro-rules";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const read = (p: string): string => readFileSync(resolve(ROOT, p), "utf8");
export const INTRO_DIR = "src/assets/intro";

export function introSources(): IntroSources {
  return {
    cart: read("src/assets/props/cart.svg"),
    cartCamp: read("src/assets/scenes/cart_camp.svg"),
    carter: read("src/assets/characters/carter.svg"),
    mira: read("src/assets/characters/mira.svg"),
    lili: read("src/assets/characters/lili.svg"),
    dani: read("src/assets/characters/dani.svg"),
  };
}

// ---- colours (palette.ts only)
const B = (name: string): string => {
  const h = BLEAK_SET[name];
  if (!h) throw new Error("no bleak colour " + name);
  return h.toUpperCase();
};
const shade = (hex: string): string => darkerShade(hex).toUpperCase();
const T = (name: string): string => {
  const t = CHARACTER_SET[name];
  if (!t) throw new Error("no character tone " + name);
  return t.hex.toUpperCase();
};
const C = {
  horse: B("dead_wood"),
  horseLine: shade(B("dead_wood")),
  mane: B("deep_slate"),
  maneLine: shade(B("deep_slate")),
  muzzle: B("weathered_wood"),
  muzzleLine: shade(B("weathered_wood")),
  hoof: B("night_slate"),
  hoofLine: shade(B("night_slate")),
  eye: B("frost"),
  pupil: B("night_slate"),
  rust: B("rust"),
  rein: B("deep_slate"),
  reinFar: shade(B("deep_slate")),
  rustLine: shade(B("rust")),
  buckle: B("storm_grey"),
  wolf: B("night_slate"),
  wolfFar: B("shadow_blue"),
  wolfRim: B("storm_grey"),
  snow: B("ash"),
  snowLine: shade(B("ash")),
  frost: B("frost"),
  bed: B("fog"),
  rock: B("storm_grey"),
  rockLine: shade(B("storm_grey")),
  star: T("warm_light"),
  starLine: shade(T("warm_light")),
  mouth: T("deep_shadow"),
  mouthLine: shade(T("deep_shadow")),
  tongue: T("blush_worn"),
  tongueLine: shade(T("blush_worn")),
};

// ---- numbers and transforms
const f = (n: number): string => String(Math.round(n * 100) / 100);
const tf = (...parts: string[]): string => parts.filter(Boolean).join(" ");
const rot = (deg: number, x: number, y: number): string =>
  deg ? "rotate(" + f(deg) + " " + f(x) + " " + f(y) + ")" : "";
const mv = (dx: number, dy: number): string =>
  dx || dy ? "translate(" + f(dx) + " " + f(dy) + ")" : "";
/** Puts the source point (ax, ay) of a figure at board (bx, by), turned by deg, scaled by s. */
const place = (bx: number, by: number, ax: number, ay: number, s: number, deg = 0): string =>
  tf(
    mv(bx, by),
    deg ? "rotate(" + f(deg) + ")" : "",
    s !== 1 ? "scale(" + f(s) + ")" : "",
    mv(-ax, -ay),
  );
const at = (transform: string, x: number, y: number): [number, number] =>
  applyMatrix(parseTransform(transform), x, y);

/** The figure scale of the family and old John in beats 1 to 3 and 5 (the cart of #65 is small). */
const FIG = 0.64;

// ---- copying source groups
type PartOpt = {
  /** transform on the part group */
  transform?: string;
  /** leaves to keep (index in document order inside the part, and the markup) */
  keep?: ((i: number, leaf: string) => boolean) | undefined;
  /** a wrapper transform for a leaf (pupils looking, a cap pushed back) */
  wrap?: (i: number, leaf: string) => string | undefined;
};

const DROP = /^look_(gaunt|mended)_/;
const UNWRAP = /^look_worn_/;
const attrsWithout = (tag: string, drop: string[]): string => {
  let t = tag;
  for (const a of drop) t = t.replace(new RegExp("\\s" + a + '\\s*=\\s*"[^"]*"', "g"), "");
  return t;
};

/** One part group of a source file, copied for a figure: ids prefixed, no look or display. */
function copyPart(
  src: string,
  part: string,
  fig: string,
  opt: PartOpt = {},
  recolour = (s: string) => s,
): string {
  const node = findById(parseSvgTree(src), part);
  if (!node) throw new Error(fig + ": no part " + part);
  let leafIndex = 0;
  const leaf = (n: ArtNode): string => {
    let m = src.slice(n.start, n.end);
    const i = leafIndex++;
    if (opt.keep && !opt.keep(i, m)) return "";
    m = m.replace(/\sid="([^"]*)"/, (_x, id: string) => ' id="' + fig + "_" + id + '"');
    m = recolour(m);
    const w = opt.wrap?.(i, m);
    return w ? '<g transform="' + w + '">' + m + "</g>" : m;
  };
  const group = (n: ArtNode, top: boolean): string => {
    const id = n.attrs["id"] ?? "";
    if (DROP.test(id)) return "";
    let open = attrsWithout(src.slice(n.start, n.openEnd), ["display"]);
    if (UNWRAP.test(id)) open = attrsWithout(open, ["id"]);
    else if (id) open = open.replace(/\sid="[^"]*"/, ' id="' + fig + "_" + id + '"');
    if (top && opt.transform) open = open.replace(/^<g/, '<g transform="' + opt.transform + '"');
    const inner = n.children.map((c) => (c.name === "g" ? group(c, false) : leaf(c))).join("");
    if (!inner && !top) return "";
    return open + inner + "</g>";
  };
  return group(node, true);
}

type Figure = {
  fig: "mira" | "lili" | "dani" | "carter";
  transform: string;
  /** part ids in paint order */
  parts: string[];
  opts?: Record<string, PartOpt>;
  /** new shapes after a part (data-new wrappers, figure-local coordinates) */
  after?: Record<string, string>;
};

function figure(src: IntroSources, spec: Figure): string {
  const file = src[spec.fig];
  const recolour = spec.fig === "carter" ? muteMuffler : (s: string) => s;
  const body = spec.parts
    .map((p) => copyPart(file, p, spec.fig, spec.opts?.[p], recolour) + (spec.after?.[p] ?? ""))
    .join("");
  return '<g id="' + spec.fig + '" transform="' + spec.transform + '">' + body + "</g>";
}

const dataNew = (what: string, inner: string): string =>
  '<g data-new="' + what + '">' + inner + "</g>";
const isPupil = (leaf: string): boolean => /^<circle[^>]*r="(5\.5|6|6\.5)"/.test(leaf);
const isGlint = (leaf: string): boolean => /^<circle[^>]*r="(1\.8|2|2\.2)"/.test(leaf);
const look =
  (dx: number, dy: number) =>
  (_i: number, l: string): string | undefined =>
    isPupil(l) || isGlint(l) ? mv(dx, dy) : undefined;
const onlyBrows = (i: number): boolean => i === 0;

// ---- the cart (beats 1 and 2: cart.svg children; beats 3 and 4: cart_camp's whole cart group)
function cartChild(src: IntroSources, id: string, inner?: string): string {
  const n = findById(parseSvgTree(src.cart), id);
  if (!n) throw new Error("cart.svg has no " + id);
  const text = src.cart.slice(n.start, n.end);
  if (!inner) return text;
  // an own transform sits on a wrapper inside the part, so the part keeps its id and paths
  const open = src.cart.slice(n.start, n.openEnd);
  return (
    open + '<g transform="' + inner + '">' + src.cart.slice(n.openEnd, n.closeStart) + "</g></g>"
  );
}
function campCart(src: IntroSources): string {
  const n = findById(parseSvgTree(src.cartCamp), "cart");
  if (!n) throw new Error("cart_camp.svg has no cart group");
  return src.cartCamp.slice(n.start, n.end);
}

// ---- the horse (new drawing; facing right, ground at y 0, rump at x 0)
type HorsePose = {
  neck: number;
  head: number;
  ears: number;
  legs: [number, number, number, number]; // back far, front far, back near, front near
  tail: number;
  mouthOpen?: boolean;
};
const LEG_BACK: [number, number] = [70, -118];
const LEG_FRONT: [number, number] = [228, -118];
const NECK: [number, number] = [236, -150];
const HEAD: [number, number] = [300, -248];
const EARS: [number, number] = [300, -272];
/** The horse's scale on the board, the same in every beat (round 6, owner: same size in every frame). */
const HORSE_S = 0.86;

function horseLeg(id: string, [x, y]: [number, number], deg: number, far: boolean): string {
  const len = 104;
  const body = far ? C.horseLine : C.horse;
  const d =
    "M" +
    f(x) +
    " " +
    f(y) +
    " C" +
    f(x + 6) +
    " " +
    f(y + 40) +
    " " +
    f(x - 4) +
    " " +
    f(y + 70) +
    " " +
    f(x) +
    " " +
    f(y + len - 12);
  const hx = x;
  const hy = y + len - 14;
  return (
    '<g id="' +
    id +
    '" data-pivot="' +
    f(x) +
    " " +
    f(y) +
    '"' +
    (deg ? ' transform="' + rot(deg, x, y) + '"' : "") +
    ">" +
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    C.horseLine +
    '" stroke-width="30" stroke-linecap="round"/>' +
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    body +
    '" stroke-width="20" stroke-linecap="round"/>' +
    '<path d="M' +
    f(hx - 15) +
    " " +
    f(hy) +
    " C" +
    f(hx - 17) +
    " " +
    f(hy + 8) +
    " " +
    f(hx - 15) +
    " " +
    f(hy + 14) +
    " " +
    f(hx - 12) +
    " " +
    f(hy + 14) +
    " L" +
    f(hx + 16) +
    " " +
    f(hy + 14) +
    " C" +
    f(hx + 19) +
    " " +
    f(hy + 14) +
    " " +
    f(hx + 19) +
    " " +
    f(hy + 8) +
    " " +
    f(hx + 14) +
    " " +
    f(hy) +
    ' Z" fill="' +
    C.hoof +
    '" stroke="' +
    C.hoofLine +
    '" stroke-width="4" stroke-linejoin="round"/>' +
    "</g>"
  );
}

function horse(pose: HorsePose, transform: string): string {
  const [bfx, ffx, bnx, fnx] = pose.legs;
  const tail =
    '<g id="horse_tail" data-pivot="34 -160" transform="' +
    rot(pose.tail, 34, -160) +
    '">' +
    '<path d="M36 -166 C4 -168 -18 -128 -16 -72 C-8 -80 -2 -86 4 -84 C2 -110 12 -134 34 -146 Z" fill="' +
    C.mane +
    '" stroke="' +
    C.maneLine +
    '" stroke-width="5" stroke-linejoin="round"/>' +
    '<path d="M18 -150 C4 -134 -4 -112 -6 -90" fill="none" stroke="' +
    C.maneLine +
    '" stroke-width="3" stroke-linecap="round"/>' +
    "</g>";
  const body =
    '<g id="horse_body">' +
    '<path d="M44 -176 C104 -196 196 -192 252 -172 C292 -154 290 -96 250 -82 C192 -66 110 -68 60 -82 C10 -96 -2 -160 44 -176 Z" fill="' +
    C.horse +
    '" stroke="' +
    C.horseLine +
    '" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="M70 -100 C110 -88 170 -88 220 -98" fill="none" stroke="' +
    C.horseLine +
    '" stroke-width="4" stroke-linecap="round"/>' +
    '<path d="M60 -168 C100 -180 150 -182 190 -176" fill="none" stroke="' +
    C.muzzle +
    '" stroke-width="4" stroke-linecap="round"/>' +
    "</g>";
  const ears =
    '<g id="horse_ears" data-pivot="' +
    EARS.join(" ") +
    '" transform="' +
    rot(pose.ears, EARS[0], EARS[1]) +
    '">' +
    '<path d="M310 -274 C312 -292 318 -304 324 -308 C326 -296 324 -282 318 -270 Z" fill="' +
    C.horseLine +
    '" stroke="' +
    C.maneLine +
    '" stroke-width="4" stroke-linejoin="round"/>' +
    '<path d="M294 -272 C294 -292 300 -306 308 -312 C312 -298 310 -284 304 -270 Z" fill="' +
    C.horse +
    '" stroke="' +
    C.horseLine +
    '" stroke-width="4" stroke-linejoin="round"/>' +
    "</g>";
  const mouth = pose.mouthOpen
    ? '<path d="M366 -200 C372 -192 380 -190 386 -194" fill="none" stroke="' +
      C.muzzleLine +
      '" stroke-width="4" stroke-linecap="round"/>'
    : '<path d="M364 -200 C372 -198 380 -198 386 -202" fill="none" stroke="' +
      C.muzzleLine +
      '" stroke-width="4" stroke-linecap="round"/>';
  const head =
    '<g id="horse_head" data-pivot="' +
    HEAD.join(" ") +
    '" transform="' +
    rot(pose.head, HEAD[0], HEAD[1]) +
    '">' +
    ears +
    '<path d="M288 -276 C312 -292 340 -284 354 -264 L382 -224 C390 -208 380 -192 362 -192 C340 -192 318 -206 300 -222 C282 -238 276 -262 288 -276 Z" fill="' +
    C.horse +
    '" stroke="' +
    C.horseLine +
    '" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="M352 -240 C372 -246 392 -230 390 -210 C388 -196 372 -188 358 -192 C344 -198 338 -230 352 -240 Z" fill="' +
    C.muzzle +
    '" stroke="' +
    C.muzzleLine +
    '" stroke-width="5" stroke-linejoin="round"/>' +
    '<ellipse cx="378" cy="-216" rx="4" ry="3" fill="' +
    C.mane +
    '"/>' +
    mouth +
    '<path d="M296 -276 C306 -286 318 -284 322 -276 C312 -272 302 -268 294 -262 Z" fill="' +
    C.mane +
    '" stroke="' +
    C.maneLine +
    '" stroke-width="3" stroke-linejoin="round"/>' +
    '<ellipse cx="320" cy="-254" rx="9" ry="11" fill="' +
    C.eye +
    '" stroke="' +
    C.horseLine +
    '" stroke-width="4"/>' +
    '<circle cx="323" cy="-252" r="5" fill="' +
    C.pupil +
    '"/>' +
    "</g>";
  const neck =
    '<g id="horse_neck" data-pivot="' +
    NECK.join(" ") +
    '" transform="' +
    rot(pose.neck, NECK[0], NECK[1]) +
    '">' +
    '<path d="M214 -176 C232 -222 262 -254 298 -266 L326 -236 C302 -222 288 -190 280 -138 C260 -130 236 -140 214 -176 Z" fill="' +
    C.horse +
    '" stroke="' +
    C.horseLine +
    '" stroke-width="6" stroke-linejoin="round"/>' +
    '<path d="M208 -170 C226 -224 258 -262 296 -276 C292 -264 300 -258 292 -248 C268 -238 248 -210 236 -168 C228 -160 214 -160 208 -170 Z" fill="' +
    C.mane +
    '" stroke="' +
    C.maneLine +
    '" stroke-width="4" stroke-linejoin="round"/>' +
    head +
    "</g>";
  return (
    '<g id="horse" transform="' +
    transform +
    '">' +
    horseLeg("horse_leg_back_far", [LEG_BACK[0] + 18, LEG_BACK[1]], bfx, true) +
    horseLeg("horse_leg_front_far", [LEG_FRONT[0] - 16, LEG_FRONT[1]], ffx, true) +
    tail +
    body +
    horseLeg("horse_leg_back_near", LEG_BACK, bnx, false) +
    horseLeg("horse_leg_front_near", LEG_FRONT, fnx, false) +
    neck +
    "</g>"
  );
}
/** A point of the horse (local coordinates, pose applied) on the board. */
function horsePoint(
  pose: HorsePose,
  transform: string,
  x: number,
  y: number,
  part: "head" | "body",
): [number, number] {
  let t = transform;
  if (part === "head")
    t = tf(transform, rot(pose.neck, NECK[0], NECK[1]), rot(pose.head, HEAD[0], HEAD[1]));
  return at(t, x, y);
}

// ---- wolves (flat silhouettes, no eyes, no teeth; beats 3 and 4 only)
// Each wolf is built from simple parts (ellipses, tapered limbs, tufts) in a local frame with the feet
// (or the bust bottom) at y 0. All parts share one winding, so one path fills their union; the same
// path drawn first with a wide stroke gives one outline round the whole silhouette (no inner lines).
type Pt = [number, number];
const ring = (pts: Pt[]): string => {
  let a = 0;
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length] as Pt;
    a += x1 * y2 - x2 * y1;
  });
  const p = a < 0 ? [...pts].reverse() : pts;
  return "M" + p.map(([x, y]) => f(x) + " " + f(y)).join(" L") + " Z";
};
/** An ellipse as four cubic arcs, always wound the same way as ring(). */
const ell = (cx: number, cy: number, rx: number, ry: number, deg = 0): string => {
  const a = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const k = 0.5523;
  const P = (x: number, y: number): string => f(cx + x * c - y * s) + " " + f(cy + x * s + y * c);
  return (
    "M" +
    P(rx, 0) +
    " C" +
    P(rx, k * ry) +
    " " +
    P(k * rx, ry) +
    " " +
    P(0, ry) +
    " C" +
    P(-k * rx, ry) +
    " " +
    P(-rx, k * ry) +
    " " +
    P(-rx, 0) +
    " C" +
    P(-rx, -k * ry) +
    " " +
    P(-k * rx, -ry) +
    " " +
    P(0, -ry) +
    " C" +
    P(k * rx, -ry) +
    " " +
    P(rx, -k * ry) +
    " " +
    P(rx, 0) +
    " Z"
  );
};
/** A limb tapering from half width wa at a to wb at b. */
const limb = (a: Pt, b: Pt, wa: number, wb: number): string => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const L = Math.hypot(dx, dy);
  const [nx, ny] = [-dy / L, dx / L];
  return ring([
    [a[0] + nx * wa, a[1] + ny * wa],
    [b[0] + nx * wb, b[1] + ny * wb],
    [b[0] - nx * wb, b[1] - ny * wb],
    [a[0] - nx * wa, a[1] - ny * wa],
  ]);
};
const tuft = (a: Pt, tip: Pt, b: Pt): string => ring([a, tip, b]);
/** Sitting, facing left (toward old John), ears up, long snout, ruff at throat and nape: box x 0 to 61, y -140 to 0. */
const WOLF_SIT = [
  ell(46, -24, 15, 22),
  ell(28, -5, 26, 6),
  ell(34, -56, 14, 30, -22),
  limb([18, -64], [16, 0], 5, 4),
  limb([24, -60], [22, 0], 4.5, 4),
  ring([
    [21, -104],
    [40, -116],
    [52, -86],
    [16, -78],
  ]),
  tuft([20, -102], [10, -94], [18, -92]),
  tuft([18, -94], [9, -84], [17, -82]),
  tuft([17, -84], [10, -74], [18, -72]),
  tuft([40, -112], [50, -108], [44, -102]),
  tuft([44, -104], [54, -98], [48, -94]),
  tuft([48, -96], [56, -88], [51, -86]),
  ring([
    [22, -116],
    [26, -140],
    [32, -118],
  ]),
  ring([
    [29, -118],
    [36, -136],
    [40, -112],
  ]),
  ell(30, -110, 11, 10),
  limb([26, -110], [3, -106], 7, 3.5),
  ell(3, -106.5, 3.5, 3.5),
].join(" ");
/** Sitting, head thrown back to howl, facing left (drawn mirrored, so it faces right): box x 2 to 56, y -142 to 0. */
const WOLF_HOWL = [
  ell(40, -24, 14, 21),
  ell(26, -5, 24, 6),
  ell(30, -50, 13, 30, -18),
  limb([14, -62], [12, 0], 5, 4),
  limb([20, -58], [18, 0], 4.5, 4),
  ring([
    [14, -110],
    [36, -112],
    [46, -80],
    [12, -76],
  ]),
  tuft([14, -104], [5, -98], [13, -94]),
  tuft([13, -96], [4, -88], [12, -84]),
  tuft([12, -86], [5, -76], [13, -74]),
  tuft([36, -110], [46, -104], [40, -98]),
  tuft([40, -100], [50, -94], [44, -90]),
  tuft([44, -92], [52, -84], [47, -80]),
  ring([
    [27, -114],
    [40, -128],
    [35, -106],
  ]),
  ell(26, -108, 10, 10),
  limb([22, -112], [11, -136], 6.5, 3.5),
  ell(11, -136, 3.5, 3.5),
].join(" ");
/**
 * Standing in three-quarter view, setting off to the right with the near foreleg lifted: short
 * thick neck with a ruff, ears up, long snout, bushy tail; box x 0 to 59, y -106 to 0.
 */
const WOLF_STEP = [
  ell(4, -38, 4.5, 13, 18),
  ell(15, -48, 12, 11),
  limb([12, -42], [11, 0], 4.5, 3.5),
  limb([19, -42], [20, 0], 4, 3.5),
  ell(30, -53, 15, 16),
  limb([29, -44], [29, 0], 5, 4),
  limb([38, -46], [47, -32], 4.5, 4),
  limb([47, -32], [45, -20], 4, 3.5),
  ell(45.5, -19, 4, 3),
  ring([
    [21, -60],
    [40, -64],
    [44, -80],
    [25, -84],
  ]),
  tuft([23, -66], [14, -62], [22, -57]),
  tuft([22, -58], [14, -51], [23, -49]),
  tuft([24, -80], [15, -79], [22, -72]),
  tuft([42, -72], [49, -66], [41, -64]),
  ring([
    [27, -92],
    [28, -106],
    [34, -94],
  ]),
  ring([
    [32, -94],
    [37, -106],
    [40, -90],
  ]),
  ell(34, -86, 9.5, 9),
  limb([37, -86], [56, -82], 6, 3.2),
  ell(56, -82.4, 3.2, 3.2),
].join(" ");
/** One wolf: the outline path (wide stroke) under the fill path, as one group named wolf_n. */
const wolf = (id: string, d: string, transform: string, near: boolean): string => {
  const fill = near ? C.wolf : C.wolfFar;
  const line = near ? C.wolfRim : C.wolf;
  return (
    '<g id="' +
    id +
    '" transform="' +
    transform +
    '">' +
    '<path d="' +
    d +
    '" fill="' +
    line +
    '" stroke="' +
    line +
    '" stroke-width="5" stroke-linejoin="round"/>' +
    '<path d="' +
    d +
    '" fill="' +
    fill +
    '"/>' +
    "</g>"
  );
};

// ---- snow, rock sliver, stars
const drift = (d: string, light = false): string =>
  '<path d="' +
  d +
  '" fill="' +
  (light ? C.frost : C.snow) +
  '" stroke="' +
  C.snowLine +
  '" stroke-width="4" stroke-linejoin="round"/>';
const puff = (x: number, y: number, r: number): string =>
  '<path d="M' +
  f(x - r) +
  " " +
  f(y) +
  " C" +
  f(x - r) +
  " " +
  f(y - r * 0.9) +
  " " +
  f(x - r * 0.2) +
  " " +
  f(y - r * 1.1) +
  " " +
  f(x) +
  " " +
  f(y - r * 0.7) +
  " C" +
  f(x + r * 0.3) +
  " " +
  f(y - r * 1.2) +
  " " +
  f(x + r) +
  " " +
  f(y - r * 0.8) +
  " " +
  f(x + r) +
  " " +
  f(y) +
  " C" +
  f(x + r) +
  " " +
  f(y + r * 0.7) +
  " " +
  f(x - r) +
  " " +
  f(y + r * 0.7) +
  " " +
  f(x - r) +
  " " +
  f(y) +
  ' Z" fill="' +
  C.frost +
  '" stroke="' +
  C.snowLine +
  '" stroke-width="3" stroke-linejoin="round"/>';
const flake = (x: number, y: number, r: number): string =>
  '<path d="M' +
  f(x - r) +
  " " +
  f(y) +
  " L" +
  f(x + r) +
  " " +
  f(y) +
  " M" +
  f(x - r / 2) +
  " " +
  f(y - r * 0.87) +
  " L" +
  f(x + r / 2) +
  " " +
  f(y + r * 0.87) +
  " M" +
  f(x - r / 2) +
  " " +
  f(y + r * 0.87) +
  " L" +
  f(x + r / 2) +
  " " +
  f(y - r * 0.87) +
  '" fill="none" stroke="' +
  C.frost +
  '" stroke-width="3" stroke-linecap="round"/>';
const star = (x: number, y: number, r: number, deg: number): string => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = ((deg + i * 36 - 90) * Math.PI) / 180;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(f(x + rr * Math.cos(a)) + " " + f(y + rr * Math.sin(a)));
  }
  return (
    '<path d="M' +
    pts.join(" L") +
    ' Z" fill="' +
    C.star +
    '" stroke="' +
    C.starLine +
    '" stroke-width="3" stroke-linejoin="round"/>'
  );
};

// =====================================================================================
// Beats
// =====================================================================================
const svgFile = (n: number, body: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" id="beat_' +
  n +
  '">\n' +
  body +
  "\n</svg>\n";
const g = (id: string, inner: string, extra = ""): string =>
  '<g id="' + id + '"' + extra + ">" + inner + "</g>";

// beat 1 and 2 share the cart in cart.svg's coordinates; riders sit in the bed (y 643 is the top of the side boards)
export const CART1 = "translate(-45 0)";
const CART2_PIVOT: [number, number] = [620, 875];
export const CART2 = "translate(50 48) rotate(-22 620 875)";
/** The far shaft starts this much higher at the cart (board units): the far side of the cart. */
const SHAFT_LIFT: [number, number] = [6, -26];

/** The family and John in the cart bed, in cart.svg coordinates (the beat adds the cart transform). */
const SEAT = {
  dani: { at: [652, 622] as [number, number], anchor: [800, 642] as [number, number] },
  mira: { at: [742, 596] as [number, number], anchor: [800, 520] as [number, number] },
  lili: { at: [836, 616] as [number, number], anchor: [800, 525] as [number, number] },
  carter: { at: [956, 560] as [number, number], anchor: [806, 560] as [number, number] },
};
function seatT(cartT: string, who: keyof typeof SEAT, deg: number): string {
  const s = SEAT[who];
  return tf(cartT, place(s.at[0], s.at[1], s.anchor[0], s.anchor[1], FIG, deg));
}
const DANI_HEAD_B1 = rot(-14, 800, 640);
/**
 * John on the cart in beats 1 and 2 (round 4 of the style gate): his seat turn and a lift in cart
 * coordinates (beat 1: he sits high on the box seat, so his hands clear the trunk lid).
 */
export const JOHN_SEAT: Record<1 | 2, { deg: number; lift: number }> = {
  1: { deg: 4, lift: -66 },
  2: { deg: 14, lift: 0 },
};
function johnT(cartT: string, beat: 1 | 2): string {
  const s = SEAT.carter;
  return tf(
    cartT,
    mv(0, JOHN_SEAT[beat].lift),
    place(s.at[0], s.at[1], s.anchor[0], s.anchor[1], FIG, JOHN_SEAT[beat].deg),
  );
}
/** Beat 2: John's arms turn at the shoulder only (degrees), one up on each side of his head. */
export const JOHN_ARMS_B2 = { right: 176, left: -150 };
/** The centre of John's hands in carter.svg (right, left). */
const HAND = { right: [706, 690] as Pt, left: [906, 690] as Pt };
/** carter.svg's arms: shoulder, wrist and the direction of the sleeve at the wrist (degrees). */
const ARM = {
  right: { shoulder: [738, 517.9] as Pt, wrist: [708, 664] as Pt, endDeg: 84.8 },
  left: { shoulder: [874, 517.9] as Pt, wrist: [904, 664] as Pt, endDeg: 95.2 },
};
/** The transform that moves carter.svg's hand of one side to a new wrist (figure coordinates). */
function hoseHandT(side: keyof typeof ARM, _c1: Pt, c2: Pt, w: Pt): string {
  const a = ARM[side];
  const endDeg = (Math.atan2(w[1] - c2[1], w[0] - c2[0]) * 180) / Math.PI;
  return tf(
    mv(w[0] - a.wrist[0], w[1] - a.wrist[1]),
    rot(endDeg - a.endDeg, a.wrist[0], a.wrist[1]),
  );
}
/**
 * A new hose arm of John (data-new, figure coordinates): carter.svg's three sleeve strokes of that
 * arm (tones and widths read from the source) on a new curve from the shoulder to the wrist.
 */
function hoseArm(
  src: IntroSources,
  side: keyof typeof ARM,
  kind: string,
  c1: Pt,
  c2: Pt,
  w: Pt,
): string {
  const node = findById(parseSvgTree(src.carter), "arm_" + side);
  const a = ARM[side];
  const d =
    "M" +
    f(a.shoulder[0]) +
    " " +
    f(a.shoulder[1]) +
    " C" +
    f(c1[0]) +
    " " +
    f(c1[1]) +
    " " +
    f(c2[0]) +
    " " +
    f(c2[1]) +
    " " +
    f(w[0]) +
    " " +
    f(w[1]);
  const sleeves = (node?.children ?? [])
    .slice(0, 3)
    .map((c) => src.carter.slice(c.start, c.end).replace(/\sd="[^"]*"/, ' d="' + d + '"'))
    .join("");
  return dataNew(kind, sleeves);
}
/** Beat 1 (AC 22): one new hose arm from each shoulder, the hands in front of his chest. */
const JOHN_B1_ARMS: Record<"right" | "left", [Pt, Pt, Pt]> = {
  right: [
    [670, 540],
    [680, 610],
    [734, 586],
  ],
  left: [
    [942, 540],
    [932, 610],
    [878, 586],
  ],
};
/** The board point of a hand of John seated in the cart. */
export function seatedHand(cartT: string, beat: 1 | 2, side: "right" | "left"): Pt {
  const p = HAND[side];
  if (beat === 1) {
    const [c1, c2, w] = JOHN_B1_ARMS[side];
    return at(tf(johnT(cartT, 1), hoseHandT(side, c1, c2, w)), p[0], p[1]);
  }
  const piv: Pt = side === "right" ? [738, 517.9] : [874, 517.9];
  return at(tf(johnT(cartT, 2), rot(JOHN_ARMS_B2[side], piv[0], piv[1])), p[0], p[1]);
}
/**
 * AC 21: two reins, one from each side of the horse's head to John's two hands; slack in beat 1,
 * taut in beat 2. Bleak-set leather tones, never the rust accent.
 * Round 7 (owner: one rein on each side of the horse): the near rein leaves the visible bit ring at the
 * corner of the mouth and lies over the near side of the head and neck. The far rein runs from the
 * far-side bit ring along the far side, so the head, neck and harness cover it: it is drawn only where
 * it shows outside the horse and the harness, as one stroke of one or more pieces (beat 1: under the
 * jaw and from behind the back; beat 2, round 8: one line from behind the upper neck).
 */
/** Round 6: the bit at the corner of the mouth (head frame); the far rein leaves its far-side ring. */
const BIT: Pt = [364, -199];
const FAR_REIN: Pt = [356, -209];
/** Round 6: the rein runs back from the bit along the jaw line (head frame), well below the eye. */
const JAW: Pt = [318, -206];
/** Round 8: beat 2's far rein bends this far along the line from the far bit to the hand. */
const B2_FAR_DIP = 0.12;
/** ...and this much lower, so it comes out from behind the upper neck, not at the ear. */
const B2_FAR_DROP = 18;
/** Round 7: the far rein passes just under the jaw on the far side (head frame), where it shows. */
const FAR_JAW: Pt = [304, -176];
function reinCurve(a: Pt, jaw: Pt, b: Pt, sag: number): Pt[] {
  const c1: Pt = [jaw[0] + (jaw[0] - a[0]) * 0.6, jaw[1] + (jaw[1] - a[1]) * 0.6];
  const c2: Pt = [jaw[0] + (b[0] - jaw[0]) * 0.7, jaw[1] + (b[1] - jaw[1]) * 0.7 + sag];
  const out: Pt[] = [];
  const n0 = Math.max(2, Math.ceil(Math.hypot(jaw[0] - a[0], jaw[1] - a[1]) / 2));
  for (let i = 0; i < n0; i++)
    out.push([a[0] + ((jaw[0] - a[0]) * i) / n0, a[1] + ((jaw[1] - a[1]) * i) / n0]);
  for (let i = 0; i <= 160; i++) out.push(bez([jaw, c1, c2, b], i / 160));
  return out;
}
/** The pieces of a polyline that lie off the drawn shapes of `cover` (grown by `grow` units). */
function visibleRuns(pts: Pt[], beat: 1 | 2, cover: string, grow: number): Pt[][] {
  const svg = svgFile(beat, g("cover", cover));
  const box = groupBox(svg, "cover");
  const m = box ? drawnMask(svg, "cover", box, 1) : null;
  const hidden = ([x, y]: Pt): boolean => {
    if (!m) return false;
    const r = Math.ceil(grow / m.cell);
    const ci = Math.floor((x - m.x0) / m.cell);
    const cj = Math.floor((y - m.y0) / m.cell);
    for (let j = cj - r; j <= cj + r; j++)
      for (let i = ci - r; i <= ci + r; i++)
        if (i >= 0 && j >= 0 && i < m.nx && j < m.ny && m.data[j * m.nx + i]) return true;
    return false;
  };
  const runs: Pt[][] = [];
  let run: Pt[] = [];
  for (const p of pts) {
    if (hidden(p)) {
      if (run.length) runs.push(run);
      run = [];
    } else run.push(p);
  }
  if (run.length) runs.push(run);
  const len = (r: Pt[]): number =>
    r.reduce(
      (s, p, i) => (i ? s + Math.hypot(p[0] - (r[i - 1] as Pt)[0], p[1] - (r[i - 1] as Pt)[1]) : 0),
      0,
    );
  return runs.filter((r) => r.length > 1 && len(r) >= 6);
}
function reins(
  pose: HorsePose,
  horseT: string,
  cartT: string,
  beat: 1 | 2,
  harness: string,
): string {
  const near = horsePoint(pose, horseT, BIT[0], BIT[1], "head");
  const far = horsePoint(pose, horseT, FAR_REIN[0], FAR_REIN[1], "head");
  const toL = seatedHand(cartT, beat, "left");
  const toR = seatedHand(cartT, beat, "right");
  const sag = beat === 1 ? 46 : 8;
  const jawNear = horsePoint(pose, horseT, JAW[0], JAW[1], "head");
  const jawFar = horsePoint(pose, horseT, FAR_JAW[0], FAR_JAW[1], "head");
  const pathOf = (runs: Pt[][]): string =>
    runs.map((r) => "M" + r.map(([x, y]) => f(x) + " " + f(y)).join(" L")).join(" ");
  // the near rein: the bit ring on the visible cheek, along the jaw, over the neck to his right hand
  const nearD =
    "M" +
    f(near[0]) +
    " " +
    f(near[1]) +
    " L" +
    f(jawNear[0]) +
    " " +
    f(jawNear[1]) +
    " C" +
    (() => {
      const c1: Pt = [
        jawNear[0] + (jawNear[0] - near[0]) * 0.6,
        jawNear[1] + (jawNear[1] - near[1]) * 0.6,
      ];
      const c2: Pt = [
        jawNear[0] + (toR[0] - jawNear[0]) * 0.7,
        jawNear[1] + (toR[1] - jawNear[1]) * 0.7 + sag,
      ];
      return [c1, c2, toR].map(([x, y]) => f(x) + " " + f(y)).join(" ");
    })();
  // the far rein: behind the head, neck and harness, so only its showing pieces are drawn
  // round 8 (owner, beat 2 only): no piece under the jaw; the far rein runs from the far bit straight
  // back behind the head, so its one visible line comes out from behind the head and upper neck
  const farRoute =
    beat === 2
      ? reinCurve(
          far,
          [
            far[0] + (toL[0] - far[0]) * B2_FAR_DIP,
            far[1] + (toL[1] - far[1]) * B2_FAR_DIP + B2_FAR_DROP,
          ],
          toL,
          sag,
        )
      : reinCurve(far, jawFar, toL, sag);
  const allRuns = visibleRuns(farRoute, beat, horse(pose, horseT) + harness, 2);
  const farRuns = beat === 2 ? allRuns.slice(-1) : allRuns;
  return g(
    "reins",
    '<path id="rein_far" d="' +
      pathOf(farRuns) +
      '" fill="none" stroke="' +
      C.reinFar +
      '" stroke-width="5" stroke-linecap="butt" stroke-linejoin="round"/>' +
      '<path id="rein_near" d="' +
      nearD +
      '" fill="none" stroke="' +
      C.rein +
      '" stroke-width="5" stroke-linecap="round"/>',
  );
}

// ---- the shaft rig (round 5 of the style gate): the horse stands between the shafts. The near
// shaft runs over the horse's flank to the collar at its shoulder; the far shaft shows between the
// cart and the rump and then lies hidden behind the near one (one shafts part, so one paint layer:
// cart.svg's own leaves, each shaft on its own wrapper transform, AC 11). The collar is a padded
// band round the neck (rust), the back band with its saddle pad and the tug loop hold the near shaft.
/** cart.svg's shaft curves (control points): far (painted first) and near. */
const SHAFT_SRC: Record<"far" | "near", Pt[]> = {
  far: [
    [1040, 690],
    [1150, 720],
    [1250, 790],
    [1338, 852],
  ],
  near: [
    [1030, 714],
    [1130, 744],
    [1220, 806],
    [1296, 862],
  ],
};
const matrixStr = (m: Matrix): string => "matrix(" + m.map((v) => f(v)).join(" ") + ")";
function invertM(m: Matrix): Matrix {
  const [a, b, c, d, e, g0] = m;
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * g0 - d * e) / det, (b * e - a * g0) / det];
}
/** The rotation and uniform scale that maps s0 to d0 and s1 to d1. */
function similarity(s0: Pt, s1: Pt, d0: Pt, d1: Pt): Matrix {
  const k = Math.hypot(d1[0] - d0[0], d1[1] - d0[1]) / Math.hypot(s1[0] - s0[0], s1[1] - s0[1]);
  const a = Math.atan2(d1[1] - d0[1], d1[0] - d0[0]) - Math.atan2(s1[1] - s0[1], s1[0] - s0[0]);
  const c = k * Math.cos(a);
  const s = k * Math.sin(a);
  return [c, s, -s, c, d0[0] - (c * s0[0] - s * s0[1]), d0[1] - (s * s0[0] + c * s0[1])];
}
/** The least-squares affine map of the points src onto dst (a Bezier maps with its control points). */
function affineFit(src: Pt[], dst: Pt[]): Matrix {
  // normal equations for [a c e] (x) and [b d f] (y) over rows [x y 1]
  const N = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const bx = [0, 0, 0];
  const by = [0, 0, 0];
  src.forEach(([x, y], i) => {
    const r = [x, y, 1];
    const [X, Y] = dst[i] as Pt;
    for (let p = 0; p < 3; p++) {
      for (let q = 0; q < 3; q++)
        (N[p] as number[])[q] =
          ((N[p] as number[])[q] as number) + (r[p] as number) * (r[q] as number);
      bx[p] = (bx[p] as number) + (r[p] as number) * X;
      by[p] = (by[p] as number) + (r[p] as number) * Y;
    }
  });
  const solve = (rhs: number[]): number[] => {
    const A = N.map((row, i) => [...row, rhs[i] as number]);
    for (let i = 0; i < 3; i++) {
      let p = i;
      for (let r = i + 1; r < 3; r++)
        if (Math.abs((A[r] as number[])[i] as number) > Math.abs((A[p] as number[])[i] as number))
          p = r;
      [A[i], A[p]] = [A[p] as number[], A[i] as number[]];
      for (let r = 0; r < 3; r++) {
        if (r === i) continue;
        const k = ((A[r] as number[])[i] as number) / ((A[i] as number[])[i] as number);
        for (let c = i; c < 4; c++)
          (A[r] as number[])[c] =
            ((A[r] as number[])[c] as number) - k * ((A[i] as number[])[c] as number);
      }
    }
    return A.map((row, i) => (row[3] as number) / (row[i] as number));
  };
  const [a, c, e] = solve(bx) as [number, number, number];
  const [b, d, g0] = solve(by) as [number, number, number];
  return [a, b, c, d, e, g0];
}
const bez = (p: Pt[], t: number): Pt => {
  const u = 1 - t;
  const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [
    w.reduce((s, k, i) => s + k * ((p[i] as Pt)[0] as number), 0),
    w.reduce((s, k, i) => s + k * ((p[i] as Pt)[1] as number), 0),
  ];
};
/** The point of a Bezier (board control points) at board x (the curve runs left to right). */
function bezAtX(p: Pt[], x: number): Pt {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (bez(p, m)[0] < x) lo = m;
    else hi = m;
  }
  return bez(p, (lo + hi) / 2);
}
/**
 * The shafts part of cart.svg with a wrapper per shaft (beats 1 and 2): the near shaft keeps its
 * start at the cart and ends at `end` (board), the far shaft starts `lift` (board units) higher at
 * the cart and joins the near one under the horse. Returns the part and the near shaft's board
 * control points.
 */
function shaftRig(
  src: IntroSources,
  cartT: string,
  end: Pt,
  lift: Pt,
): { svg: string; near: Pt[] } {
  const cm = parseTransform(cartT);
  const inv = invertM(cm);
  const near = SHAFT_SRC.near;
  const far = SHAFT_SRC.far;
  const nearM = similarity(near[0] as Pt, near[3] as Pt, near[0] as Pt, applyMatrix(inv, ...end));
  const nearCtl = near.map(([x, y]) => applyMatrix(nearM, x, y));
  const lin = (v: Pt): Pt => [inv[0] * v[0] + inv[2] * v[1], inv[1] * v[0] + inv[3] * v[1]];
  const off = [lift, [lift[0] * -0.6, lift[1] * -0.6] as Pt, [0, 0] as Pt, [0, 0] as Pt].map(lin);
  const farM = affineFit(
    far,
    nearCtl.map(([x, y], i) => [x + (off[i] as Pt)[0], y + (off[i] as Pt)[1]] as Pt),
  );
  const node = findById(parseSvgTree(src.cart), "shafts");
  if (!node) throw new Error("cart.svg has no shafts");
  const leaves = node.children.map((c) => src.cart.slice(c.start, c.end));
  const wrap = (m: Matrix, inner: string): string =>
    '<g transform="' + matrixStr(m) + '">' + inner + "</g>";
  const svg =
    src.cart.slice(node.start, node.openEnd) +
    wrap(farM, (leaves[0] ?? "") + (leaves[1] ?? "")) +
    wrap(nearM, (leaves[2] ?? "") + (leaves[3] ?? "")) +
    wrap(farM, leaves[4] ?? "") +
    wrap(nearM, leaves[5] ?? "") +
    "</g>";
  return { svg, near: nearCtl.map(([x, y]) => applyMatrix(cm, x, y)) };
}
/**
 * Round 6 of the style gate (owner: the collar must sit round the neck): the collar lives in the
 * neck's own frame, centred on the neck's cross-section near its base (crest point at t 0.2 of the
 * crest curve, throat point at t 0.8 of the throat curve), its long axis from crest to throat. Local
 * +y runs from the crest to the throat, local +x along the neck toward the head.
 */
const COLLAR_C: Pt = [256, -184.5];
const COLLAR_DEG = -59.8;
/** half the long axis (the neck's depth plus the padding) and the near half's bulge (perspective) */
const COLLAR_A = 45;
const COLLAR_B = 15;
function collarFrame(pose: HorsePose, horseT: string): string {
  return tf(
    horseT,
    rot(pose.neck, NECK[0], NECK[1]),
    mv(COLLAR_C[0], COLLAR_C[1]),
    rot(COLLAR_DEG, 0, 0),
  );
}
/** The hook on the collar's near half where the near shaft ends (a little below the middle). */
const COLLAR_HOOK: Pt = [COLLAR_B * Math.sqrt(1 - 0.09) + 3, 0.3 * COLLAR_A];
/**
 * The near half of a ring round the neck as a closed band (polygon points): the half-ellipse of half
 * axes a (crest to throat) and b (toward the viewer), hMid thick at the middle, hEnd at the two ends,
 * where the ring turns away behind the neck. The far half is not drawn: the neck hides it.
 */
function nearHalf(a: number, b: number, hMid: number, hEnd: number, offX = 0, n = 24): string {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (Math.PI * i) / n;
    pts.push([offX + (b + hMid) * Math.sin(t), -(a + hEnd) * Math.cos(t)]);
  }
  for (let i = n; i >= 0; i--) {
    const t = (Math.PI * i) / n;
    pts.push([offX + (b - hMid) * Math.sin(t), -(a - hEnd) * Math.cos(t)]);
  }
  return pts.map(([x, y]) => f(x) + "," + f(y)).join(" ");
}
/**
 * The harness of beats 1 to 3: the back band with its saddle pad and the tug loop round the near
 * shaft (bleak leather tones), then the collar (rust, the accent) over the shaft's end.
 */
/** The board point where the near shaft ends: on the collar's near side, a little below its middle. */
const shaftEnd = (pose: HorsePose, horseT: string): Pt =>
  at(collarFrame(pose, horseT), COLLAR_HOOK[0], COLLAR_HOOK[1]);
function harnessRig(
  pose: HorsePose,
  horseT: string,
  nearShaft: Pt[],
  hookAt: Pt = COLLAR_HOOK,
): string {
  // no path in the harness: a path end on the horse would lie in cart.svg's loose rope box (the
  // AC 21 check against a rope from the horse to the luggage), so the straps are rects and ellipses
  const band = horsePoint(pose, horseT, 176, -196, "body");
  const belly = horsePoint(pose, horseT, 172, -70, "body");
  const tug = bezAtX(nearShaft, band[0] + (belly[0] - band[0]) * 0.4);
  const ht = parseTransform(horseT);
  const s = Math.sqrt(Math.abs(ht[0] * ht[3] - ht[1] * ht[2]));
  const len = Math.hypot(belly[0] - band[0], belly[1] - band[1]);
  const deg = (Math.atan2(belly[1] - band[1], belly[0] - band[0]) * 180) / Math.PI - 90;
  const strapT = tf(mv(band[0], band[1]), rot(deg, 0, 0));
  const back =
    '<rect x="' +
    f(-6 * s) +
    '" y="0" width="' +
    f(12 * s) +
    '" height="' +
    f(len) +
    '" rx="' +
    f(5 * s) +
    '" transform="' +
    strapT +
    '" fill="' +
    C.rein +
    '" stroke="' +
    C.reinFar +
    '" stroke-width="' +
    f(4 * s) +
    '"/>';
  const pad =
    '<ellipse cx="177" cy="-198" rx="30" ry="10" transform="' +
    horseT +
    '" fill="' +
    C.rein +
    '" stroke="' +
    C.reinFar +
    '" stroke-width="5"/>';
  const loopRect = (col: string, w: number): string =>
    '<rect x="' +
    f(tug[0] - 11 * s) +
    '" y="' +
    f(tug[1] - 19 * s) +
    '" width="' +
    f(22 * s) +
    '" height="' +
    f(38 * s) +
    '" rx="' +
    f(9 * s) +
    '" fill="none" stroke="' +
    col +
    '" stroke-width="' +
    f(w * s) +
    '"/>';
  const loop = loopRect(C.reinFar, 9) + loopRect(C.rein, 4);
  // round 6: only the near half of the collar shows, over the neck; the far half lies behind it
  const t0 = 0.45;
  const collarSvg =
    '<g transform="' +
    collarFrame(pose, horseT) +
    '">' +
    '<polygon points="' +
    nearHalf(COLLAR_A, COLLAR_B, 9, 5) +
    '" fill="' +
    C.rust +
    '" stroke="' +
    C.rustLine +
    '" stroke-width="4" stroke-linejoin="round"/>' +
    '<polygon points="' +
    nearHalf(COLLAR_A - 8, COLLAR_B + 2, 1.6, 1.2) +
    '" fill="' +
    C.buckle +
    '"/>' +
    '<circle cx="' +
    f((COLLAR_B + 2) * Math.sin(t0)) +
    '" cy="' +
    f(-(COLLAR_A - 8) * Math.cos(t0)) +
    '" r="5" fill="none" stroke="' +
    C.buckle +
    '" stroke-width="3"/>' +
    "</g>";
  // round 6: the bit ring at the corner of the mouth, where both reins end
  const bit =
    '<g transform="' +
    tf(horseT, rot(pose.neck, NECK[0], NECK[1]), rot(pose.head, HEAD[0], HEAD[1])) +
    '"><circle cx="' +
    BIT[0] +
    '" cy="' +
    BIT[1] +
    '" r="6" fill="none" stroke="' +
    C.buckle +
    '" stroke-width="3"/></g>';
  const end = at(collarFrame(pose, horseT), hookAt[0], hookAt[1]);
  const hook =
    '<circle cx="' +
    f(end[0]) +
    '" cy="' +
    f(end[1]) +
    '" r="' +
    f(7 * s) +
    '" fill="' +
    C.buckle +
    '" stroke="' +
    shade(C.buckle) +
    '" stroke-width="' +
    f(3 * s) +
    '"/>';
  return back + pad + loop + collarSvg + hook + bit;
}

function riders(src: IntroSources, cartT: string, beat: 1 | 2): string[] {
  const surprised = beat === 2;
  const headT = beat === 1 ? DANI_HEAD_B1 : "";
  const dani = figure(src, {
    fig: "dani",
    transform: seatT(cartT, "dani", beat === 1 ? -4 : 10),
    parts: ["arm_right", "arm_left", "body", "head", "accent", "eyes_open", "face_happy"],
    opts: {
      arm_right: { transform: rot(beat === 1 ? 10 : 24, 770, 652) },
      arm_left: { transform: rot(beat === 1 ? -10 : -40, 830, 652) },
      head: { transform: headT },
      accent: { transform: beat === 1 ? headT : tf(mv(30, -150), rot(-28, 800, 560)) },
      eyes_open: { transform: headT, wrap: look(0, beat === 1 ? -4 : 0) },
      face_happy: { transform: headT, keep: surprised ? onlyBrows : undefined },
    },
    after: {
      head: surprised
        ? dataNew(
            "hair_under_hat",
            '<path d="M756 586 C752 558 774 542 800 542 C826 542 848 558 844 586 C838 576 830 580 822 572 C814 582 806 574 798 580 C790 572 782 582 774 574 C766 582 760 578 756 586 Z" fill="' +
              T("hair") +
              '" stroke="' +
              shade(T("hair")) +
              '" stroke-width="4" stroke-linejoin="round"/>',
          )
        : "",
      face_happy:
        beat === 1
          ? '<g transform="' +
            headT +
            '">' +
            dataNew(
              "tongue",
              '<path d="M792 625 C791 641 809 641 808 625 C803 627 797 627 792 625 Z" fill="' +
                C.tongue +
                '" stroke="' +
                C.tongueLine +
                '" stroke-width="3" stroke-linejoin="round"/><path d="M800 628 L800 634" fill="none" stroke="' +
                C.tongueLine +
                '" stroke-width="2" stroke-linecap="round"/>',
            ) +
            "</g>"
          : dataNew(
              "o_mouth",
              '<ellipse cx="800" cy="627" rx="6" ry="8" fill="' +
                C.mouth +
                '" stroke="' +
                C.mouthLine +
                '" stroke-width="3"/>',
            ),
    },
  });
  const lili = figure(src, {
    fig: "lili",
    transform: seatT(cartT, "lili", beat === 1 ? 2 : -8),
    parts: [
      "arm_right",
      "arm_left",
      "body",
      "head",
      "accent",
      "eyes_open",
      surprised ? "face_happy" : "face_neutral",
    ],
    opts: {
      arm_right: { transform: rot(surprised ? 30 : 6, 770, 548) },
      arm_left: { transform: rot(surprised ? -40 : -6, 830, 548) },
      eyes_open: { wrap: look(beat === 1 ? -5 : 0, beat === 1 ? 1 : 0) },
      face_happy: { keep: onlyBrows },
    },
    after: surprised
      ? {
          face_happy: dataNew(
            "o_mouth",
            '<ellipse cx="800" cy="508" rx="6" ry="8" fill="' +
              C.mouth +
              '" stroke="' +
              C.mouthLine +
              '" stroke-width="3"/>',
          ),
        }
      : {},
  });
  const mira = figure(src, {
    fig: "mira",
    transform: seatT(cartT, "mira", 0),
    parts: [
      "body",
      "head",
      "accent",
      "eyes_open",
      surprised ? "face_happy" : "face_neutral",
      "arm_right",
      "arm_left",
    ],
    opts: {
      arm_right: { transform: rot(surprised ? 60 : 56, 750, 522) },
      arm_left: { transform: rot(surprised ? -72 : -68, 846, 524) },
      eyes_open: { wrap: look(beat === 1 ? 4 : 0, 0) },
      face_happy: { keep: onlyBrows },
    },
    after: surprised
      ? {
          face_happy: dataNew(
            "o_mouth",
            '<ellipse cx="800" cy="467" rx="7" ry="9" fill="' +
              C.mouth +
              '" stroke="' +
              C.mouthLine +
              '" stroke-width="3"/>',
          ),
        }
      : {},
  });
  const capB2 = tf(rot(-18, 806, 440), mv(-8, -12));
  // AC 21 / 22, round 4: one arm from each shoulder, one rein in each hand. Beat 1: new hose arms
  // (data-new), the hands in front of his chest over the trunk lid. Beat 2: carter.svg's arms turned
  // at the shoulder only, one up on each side of his head, painted behind the head.
  const handsOnly = (side: "right" | "left"): PartOpt => {
    const [c1, c2, w] = JOHN_B1_ARMS[side];
    return { keep: (i) => i >= 3, wrap: () => hoseHandT(side, c1, c2, w) };
  };
  const carter = figure(src, {
    fig: "carter",
    transform: johnT(cartT, beat),
    parts:
      beat === 1
        ? ["body", "head", "accent", "eyes_open", "face_neutral", "arm_right", "arm_left"]
        : ["arm_right", "arm_left", "body", "head", "accent", "eyes_open", "face_worried"],
    after:
      beat === 1
        ? {
            face_neutral:
              hoseArm(src, "right", "arm_hose_right", ...JOHN_B1_ARMS.right) +
              hoseArm(src, "left", "arm_hose_left", ...JOHN_B1_ARMS.left),
          }
        : {},
    opts: {
      arm_right:
        beat === 1 ? handsOnly("right") : { transform: rot(JOHN_ARMS_B2.right, 738, 517.9) },
      arm_left: beat === 1 ? handsOnly("left") : { transform: rot(JOHN_ARMS_B2.left, 874, 517.9) },
      head: {
        transform: beat === 1 ? rot(8, 806, 526) : "",
        wrap: (i) => (i >= 19 ? (beat === 1 ? mv(0, 10) : capB2) : undefined),
      },
      eyes_open: {
        transform: beat === 1 ? rot(8, 806, 526) : "",
        wrap: look(4, beat === 1 ? 3 : 0),
      },
      face_neutral: { transform: rot(8, 806, 526) },
      accent: { transform: beat === 1 ? rot(4, 806, 526) : "" },
    },
  });
  return [dani, lili, mira, carter];
}
/** Where a rider's source point lands on the board. */
const riderPoint = (
  cartT: string,
  who: keyof typeof SEAT,
  deg: number,
  x: number,
  y: number,
  inner = "",
): [number, number] => at(tf(seatT(cartT, who, deg), inner), x, y);

function beat1(src: IntroSources): string {
  const pose: HorsePose = { neck: 34, head: 14, ears: 18, legs: [8, -10, -6, 16], tail: 6 };
  const horseT = "translate(1064 872) scale(" + HORSE_S + ")";
  const [dani, lili, mira, carter] = riders(src, CART1, 1);
  const nose = horsePoint(pose, horseT, 392, -205, "head");
  const snow =
    drift(
      "M880 878 C900 856 940 846 980 850 C1020 852 1060 862 1084 880 C1040 884 940 886 880 878 Z",
    ) +
    drift("M560 886 C600 874 660 872 700 884 C660 892 600 892 560 886 Z", true) +
    puff(nose[0] + 22, nose[1] - 4, 14) +
    flake(...riderPoint(CART1, "dani", -4, 806, 560, DANI_HEAD_B1), 7);
  const cart = g(
    "cart",
    cartChild(src, "tarp") + cartChild(src, "rope"),
    ' transform="' + CART1 + '" data-pivot="0 0"',
  );
  const rig = shaftRig(src, CART1, shaftEnd(pose, horseT), SHAFT_LIFT);
  const harness = harnessRig(pose, horseT, rig.near);
  const front = g(
    "cart_front",
    cartChild(src, "trunk") +
      cartChild(src, "cart_body") +
      cartChild(src, "wheels") +
      cartChild(src, "lantern") +
      rig.svg,
    ' transform="' + CART1 + '" data-pivot="0 0"',
  );
  return svgFile(
    1,
    [
      g("snow", snow),
      cart,
      mira,
      dani,
      lili,
      carter,
      horse(pose, horseT),
      front,
      g("harness", harness),
      reins(pose, horseT, CART1, 1, harness),
    ].join("\n"),
  );
}

function beat2(src: IntroSources): string {
  const pose: HorsePose = {
    neck: -6,
    head: -26,
    ears: -8,
    legs: [-6, 10, 4, -14],
    tail: -14,
    mouthOpen: true,
  };
  const horseT = "translate(1058 872) scale(" + HORSE_S + ")";
  const [dani, lili, mira, carter] = riders(src, CART2, 2);
  const pv = ' data-pivot="' + CART2_PIVOT.join(" ") + '"';
  const cart = g(
    "cart",
    cartChild(src, "tarp", rot(-8, 600, 640)) + cartChild(src, "rope", rot(-8, 600, 640)),
    ' transform="' + CART2 + '"' + pv,
  );
  const rig = shaftRig(src, CART2, shaftEnd(pose, horseT), SHAFT_LIFT);
  const harness = harnessRig(pose, horseT, rig.near);
  const front = g(
    "cart_front",
    cartChild(src, "trunk", tf(mv(-26, -6), rot(-10, 948, 651))) +
      cartChild(src, "cart_body") +
      cartChild(src, "wheels") +
      cartChild(src, "lantern", rot(10, 1046, 667)) +
      rig.svg,
    ' transform="' + CART2 + '"' + pv,
  );
  const hub = at(CART2, 962, 790);
  const snow =
    puff(hub[0] + 50, hub[1] + 62, 22) +
    puff(hub[0] + 82, hub[1] + 48, 14) +
    puff(hub[0] - 40, hub[1] + 70, 16) +
    drift("M560 898 C600 878 680 872 740 886 C700 900 600 902 560 898 Z");
  const sliver =
    '<path d="M' +
    f(hub[0] - 34) +
    " " +
    f(hub[1] + 74) +
    " C" +
    f(hub[0] - 10) +
    " " +
    f(hub[1] + 66) +
    " " +
    f(hub[0] + 24) +
    " " +
    f(hub[1] + 66) +
    " " +
    f(hub[0] + 50) +
    " " +
    f(hub[1] + 76) +
    " C" +
    f(hub[0] + 24) +
    " " +
    f(hub[1] + 80) +
    " " +
    f(hub[0] - 8) +
    " " +
    f(hub[1] + 80) +
    " " +
    f(hub[0] - 34) +
    " " +
    f(hub[1] + 74) +
    ' Z" fill="' +
    C.rock +
    '" stroke="' +
    C.rockLine +
    '" stroke-width="4" stroke-linejoin="round"/>';
  return svgFile(
    2,
    [
      g("snow", snow),
      cart,
      mira,
      dani,
      lili,
      carter,
      horse(pose, horseT),
      front,
      g("rock_sliver", sliver),
      g("harness", harness),
      reins(pose, horseT, CART2, 2, harness),
    ].join("\n"),
  );
}

// =====================================================================================
// Beats 3 to 5 (round 3 of the style gate, owner answer of 2026-12-07): the family lies in beats 3
// and 4 where it wakes in beat 5, on the ground line of the cart's rear wheel; the cart (cart_camp,
// AC 11) is painted over it, so the hanging tarp sheet covers the figures it overlaps. A snow drift
// heaped against the rear wheel (snow group, painted over the cart) takes the legs that would
// otherwise pass behind the wheel, the same drift in all three beats.
// =====================================================================================
const G_LINE = 877.47; // the rear wheel's ground contact (AC 18, read from the files by the check)
/**
 * Round 6 (AC 20 c, "in front of the cart, not under it"): where the family lies in beats 3 and 4
 * (Dani's left edge, Mira's and Lili's right edges) and how far each figure's beat 5 box centre sits
 * from it (at most 24, AC 20 b). Dani clears the tarp's hanging corner (it reaches x 600 at the ground).
 */
const FAM_AT = { dani: 590, mira: 928, lili: 920 };
/** Round 6: Dani sits back on his heels (leaning away from Mira) so his face clears her head. */
const DANI_B5_TILT = -6;
/** Round 6: Lili's mitten rests on Mira's arm, clear of her face (degrees at the shoulder). */
const LILI_B5_ARM = 14;
/**
 * Round 6 (owner: the stars are Mira's symbol): five stars on a tight ring hugging her head (half axes
 * and lift, board units), none toward Dani's face (upper left) or over her own face.
 */
const STAR_RING: [number, number, number] = [52, 40, 0];
const STAR_ANGLES = [160, 215, 270, 325, 20];
const FAM_B5_DX = { dani: -20, mira: 20, lili: 0 };
const boxIn = (n: number, body: string, id: string): Box => {
  const b = groupBox(svgFile(n, body), id);
  if (!b) throw new Error("beat " + n + ": " + id + " draws nothing");
  return b;
};
/**
 * Builds a figure with transform T, measures it and moves it so that its box lands with the given
 * left edge (or centre x) and bottom edge. Returns the figure markup and the final transform.
 */
function fitFigure(
  build: (t: string) => string,
  id: string,
  t: string,
  x: { left?: number; centre?: number; right?: number },
  bottom: number,
): { svg: string; t: string; box: Box } {
  const b = boxIn(3, build(t), id);
  const dx =
    x.left !== undefined
      ? x.left - b.x0
      : x.right !== undefined
        ? x.right - b.x1
        : (x.centre ?? 0) - (b.x0 + b.x1) / 2;
  const t2 = tf(mv(dx, bottom - b.y1), t);
  const svg = build(t2);
  return { svg, t: t2, box: boxIn(3, svg, id) };
}

/** A flat fog-grey bed under a thing (AC 18 (a)): its bottom edge sits inside the bed, no line below. */
const bed = (b: Box, share = 0.9, below = 1.5): string => {
  const cx = (b.x0 + b.x1) / 2;
  const rx = ((b.x1 - b.x0) * share) / 2;
  return '<path d="' + ell(cx, b.y1 + below - 5.5, rx, 5.5) + '" fill="' + C.bed + '"/>';
};
/** The drift heaped against the rear wheel (x 586 to 800), resting on its own flat bed. */
const WHEEL_DRIFT =
  "M592 884 C604 864 630 852 662 848 C700 844 742 846 770 858 C784 866 792 876 790 884 C730 888 650 888 592 884 Z";
function wheelDrift(): string {
  const d = drift(WHEEL_DRIFT, true);
  return bed(boxIn(3, g("d", d), "d"), 0.94, 0.5) + d;
}

// ---- the family lying still (beats 3 and 4): stunned, not unconscious, never a closed-eye face
type Lying = { svg: string; box: Box };
/** Dani on his back, head to the left under the tarp's edge, yellow hat on, open dazed eyes. */
function daniLying(src: IntroSources): Lying {
  const build = (t: string): string =>
    figure(src, {
      fig: "dani",
      transform: t,
      parts: [
        "leg_right",
        "leg_left",
        "arm_right",
        "arm_left",
        "body",
        "head",
        "accent",
        "eyes_open",
        "face_neutral",
      ],
      opts: {
        leg_right: { transform: rot(6, 788, 750) },
        leg_left: { transform: rot(-6, 812, 750) },
        arm_right: { transform: rot(-16, 770, 652) },
        arm_left: { transform: rot(16, 830, 652) },
        eyes_open: { wrap: look(4, -3) },
      },
    });
  const r = fitFigure(build, "dani", place(0, 0, 800, 700, FIG, -90), { left: FAM_AT.dani }, 888.5);
  return { svg: r.svg, box: r.box };
}
/** Lili on her back in front, head to the right under the cart, open dazed eyes looking up. */
function liliLying(src: IntroSources): Lying {
  const build = (t: string): string =>
    figure(src, {
      fig: "lili",
      transform: t,
      parts: [
        "leg_right",
        "leg_left",
        "arm_right",
        "arm_left",
        "body",
        "head",
        "accent",
        "eyes_open",
        "face_neutral",
      ],
      opts: {
        leg_right: { transform: rot(4, 788, 690) },
        leg_left: { transform: rot(-4, 812, 690) },
        arm_right: { transform: rot(-12, 770, 548) },
        arm_left: { transform: rot(12, 830, 548) },
        eyes_open: { wrap: look(-4, -3) },
      },
    });
  const r = fitFigure(build, "lili", place(0, 0, 800, 620, FIG, 90), { right: FAM_AT.lili }, 885);
  return { svg: r.svg, box: r.box };
}
/**
 * Mira behind Lili, head to the left (round 6, owner: the back of her head read as a stranger's head
 * with nobody under it): she lies face up like the children, eyes open and dazed, looking up, so all
 * three faces read; no closed-eye face (AC 20 d).
 */
/** Round 6: her head end a little raised on the snow so her face shows above Dani's (degrees). */
const MIRA_LIE_DEG = -80;
function miraLying(src: IntroSources): Lying {
  const build = (t: string): string =>
    figure(src, {
      fig: "mira",
      transform: t,
      parts: [
        "leg_right",
        "leg_left",
        "arm_right",
        "arm_left",
        "body",
        "accent",
        "head",
        "eyes_open",
        "face_neutral",
      ],
      opts: {
        leg_right: { transform: rot(10, 782, 690) },
        leg_left: { transform: rot(2, 818, 690) },
        arm_right: { transform: rot(-8, 750, 522) },
        arm_left: { transform: rot(18, 846, 524) },
        eyes_open: { wrap: look(-3, -4) },
      },
    });
  const r = fitFigure(
    build,
    "mira",
    place(0, 0, 800, 620, FIG, MIRA_LIE_DEG),
    { right: FAM_AT.mira },
    868,
  );
  return { svg: r.svg, box: r.box };
}
function familyLying(src: IntroSources): { mira: Lying; lili: Lying; dani: Lying } {
  return { mira: miraLying(src), lili: liliLying(src), dani: daniLying(src) };
}
/** The snow of beats 3 and 4: the wheel drift and a flat bed at every figure's bottom edge. */
function familySnow(fam: { mira: Lying; lili: Lying; dani: Lying }): string {
  return (
    wheelDrift() +
    bed(fam.mira.box, 0.9, 0.5) +
    bed(fam.lili.box, 0.9, 0.5) +
    bed(fam.dani.box, 0.9, 0.5)
  );
}

// ---- beat 3: old John frozen in fear on the right, by the front wheel; the family lies still
/** cart_camp's near shaft (control points) on the board: beats 3 and 4 copy that cart unchanged. */
function campShaft(src: IntroSources, which: "near" | "far"): Pt[] {
  const n = findById(parseSvgTree(src.cartCamp), "cart");
  const m = parseTransform(n?.attrs["transform"]);
  return SHAFT_SRC[which].map(([x, y]) => applyMatrix(m, x, y));
}
/**
 * Beat 3 (round 6: the horse keeps its beats 1 and 2 size, 0.86, in every beat): the near shaft of
 * cart_camp runs along the horse's side to the collar's hook; the horse stands as far back as AC 9
 * (a3) asks: the neck is carried lower and longer (pose), so the collar between the two shaft tips
 * sits far enough ahead of the rump for the box to start at x 1060 or less.
 */
/**
 * Beat 3: the shaft tips are fixed (cart_camp, AC 11) and the far one lies 22 above the near one, so
 * the near shaft hooks onto the upper part of the collar (the hame's top) and the far tip passes above
 * the crest instead of over the neck and head.
 */
const B3_HOOK_T = 1.4;
const COLLAR_HOOK_B3: Pt = (() => {
  const t = B3_HOOK_T;
  return [(COLLAR_B + 2) * Math.sin(t) + 3, -(COLLAR_A - 8) * Math.cos(t)];
})();
/** where the collar's hook sits between cart_camp's near (0) and far (1) shaft tips */
const HORSE_B3_HOOK = 0;
/** Beat 3: the horse stands on the far slope of the hump, its body tilted with the shafts (degrees). */
const HORSE_B3_TILT = 14;
const HORSE_B3: HorsePose = {
  neck: 40,
  head: 0,
  ears: 46,
  // the legs turn back by the tilt, so they stand upright
  legs: [4 - HORSE_B3_TILT, -6 - HORSE_B3_TILT, -4 - HORSE_B3_TILT, 8 - HORSE_B3_TILT],
  tail: -14,
};
function beat3HorseT(src: IntroSources): string {
  const near = campShaft(src, "near")[3] as Pt;
  const far = campShaft(src, "far")[3] as Pt;
  const inner = tf(rot(HORSE_B3_TILT, 0, 0), "scale(" + HORSE_S + ")");
  // the collar's hook between the two shaft tips (the far tip ends behind the collar band)
  const hook0 = at(collarFrame(HORSE_B3, inner), COLLAR_HOOK_B3[0], COLLAR_HOOK_B3[1]);
  const k = HORSE_B3_HOOK;
  const hook: Pt = [near[0] + (far[0] - near[0]) * k, near[1] + (far[1] - near[1]) * k];
  return tf(mv(hook[0] - hook0[0], hook[1] - hook0[1]), inner);
}
function beat3(src: IntroSources): string {
  const pose = HORSE_B3;
  const horseT = beat3HorseT(src);
  const headT = rot(10, 806, 526);
  const build = (t: string): string =>
    figure(src, {
      fig: "carter",
      transform: t,
      parts: [
        "leg_right",
        "leg_left",
        "body",
        "accent",
        "head",
        "eyes_open",
        "face_worried",
        "arm_right",
        "arm_left",
      ],
      opts: {
        // stiff, feet a little apart, arms dropped at his sides with the hands open (AC 19)
        leg_right: { transform: rot(4, 774, 700) },
        leg_left: { transform: rot(-4, 838, 700) },
        arm_right: { transform: rot(-10, 738, 517.9) },
        arm_left: { transform: rot(10, 874, 517.9) },
        // head turned toward the wolves on the right, eyes wide on them, cap knocked crooked
        head: { transform: headT, wrap: (i) => (i >= 19 ? rot(10, 806, 440) : undefined) },
        eyes_open: { transform: headT, wrap: look(6, -4) },
        face_worried: { transform: headT },
        accent: { transform: rot(3, 806, 526) },
      },
    });
  const john = fitFigure(build, "carter", place(0, 0, 806, 800, FIG, 0), { right: 1068 }, 906);
  const fam = familyLying(src);
  // the near wolf sits and stares at John; the howler behind, mirrored so its head rises clear
  const wolves =
    wolf("wolf_2", WOLF_HOWL, "translate(1137.5 600) scale(-0.8 0.84)", false) +
    wolf("wolf_1", WOLF_SIT, "translate(1059 600) scale(0.84 0.95)", true);
  return svgFile(
    3,
    [
      g("wolves", wolves),
      g("snow", familySnow(fam)),
      horse(pose, horseT),
      campCart(src),
      fam.mira.svg,
      fam.lili.svg,
      fam.dani.svg,
      g("harness", harnessRig(pose, horseT, campShaft(src, "near"), COLLAR_HOOK_B3)),
      john.svg,
    ].join("\n"),
  );
}

// ---- beat 4: John rides the horse away ahead of the shafts, looking back at the pack
const HORSE_B4: HorsePose = { neck: 10, head: -8, ears: 56, legs: [56, -50, 46, -62], tail: -44 };
/** Round 6: the horse and John keep their size of the other beats (owner: same size in every frame). */
const HORSE_B4_S = HORSE_S;
const JOHN_B4_S = FIG;
/** Round 6: the near leg bends at the knee: the thigh (leg_right's trouser strokes, its boot left out)
 * runs forward and down from the hip under the coat, the shin (leg_left with its boot) hangs from the knee. */
const B4_THIGH = -85;
const B4_SHIN = -12;
const B4_HIP: Pt = [838, 700];
/** The knee: the end of leg_right's trouser stroke, moved to the hip and turned by B4_THIGH. */
const B4_KNEE: Pt = (() => {
  const a = (B4_THIGH * Math.PI) / 180;
  const [dx, dy] = [768 - 774, 778 - 700];
  return [
    B4_HIP[0] + dx * Math.cos(a) - dy * Math.sin(a),
    B4_HIP[1] + dx * Math.sin(a) + dy * Math.cos(a),
  ];
})();
/** Round 5: the right arm reaches across his chest to the mane (degrees at the shoulder). */
const B4_ARM = -88;
/** Round 5: the cap arm turns at the shoulder and is foreshortened along its length only (k). */
const B4_CAP_ARM = { deg: 145, k: 0.9 };
const B4_SIT = 650; // carter.svg y that sits on the horse's back (the coat hem hangs over its side)
function beat4(src: IntroSources): string {
  const fam = familyLying(src);
  const camp = campCart(src);
  // R: the right edge of cart_body, wheels and the hump's rock (AC 7); the horse starts 22 past it
  const tmp = svgFile(4, camp);
  const rockB = (() => {
    const rock = findById(parseSvgTree(src.cartCamp), "rock");
    let b: Box | null = null;
    const walk = (e: ArtNode): void => {
      if (e.name === "path") {
        const s = groupBox(
          svgFile(
            4,
            '<g id="p" transform="' +
              chainT(e) +
              '">' +
              src.cartCamp.slice(e.start, e.end) +
              "</g>",
          ),
          "p",
        );
        if (s)
          b = b
            ? {
                x0: Math.min(b.x0, s.x0),
                y0: Math.min(b.y0, s.y0),
                x1: Math.max(b.x1, s.x1),
                y1: Math.max(b.y1, s.y1),
              }
            : s;
      }
      e.children.forEach(walk);
    };
    if (rock) walk(rock);
    return b as Box | null;
  })();
  const R = Math.max(
    groupBox(tmp, "cart_body")?.x1 ?? 0,
    groupBox(tmp, "wheels")?.x1 ?? 0,
    rockB?.x1 ?? 0,
  );
  const h0 = groupBox(
    svgFile(4, horse(HORSE_B4, "translate(0 880) scale(" + HORSE_B4_S + ")")),
    "horse",
  );
  const horseT = "translate(" + f(R + 22 - (h0?.x0 ?? 0)) + " 895) scale(" + HORSE_B4_S + ")";
  // John sits toward the horse's rear, leaning forward, one hand on his cap, looking back over his
  // shoulder at the wolves (head turned back, eyes on the pack)
  const seat = horsePoint(HORSE_B4, horseT, 74, -186, "body");
  const headT = rot(-46, 806, 526);
  const johnB = (t: string): string =>
    figure(src, {
      fig: "carter",
      transform: t,
      // round 4: astride, the far leg hidden behind the horse; round 6: the near leg bends at the
      // knee over the horse's side (thigh and shin painted under the coat, the knee out in front)
      parts: [
        "leg_left",
        "leg_right",
        "body",
        "accent",
        "arm_right",
        "head",
        "eyes_open",
        "face_worried",
        "arm_left",
      ],
      opts: {
        leg_left: {
          transform: tf(mv(B4_KNEE[0] - B4_HIP[0], B4_KNEE[1] - B4_HIP[1]), rot(B4_SHIN, 838, 700)),
        },
        leg_right: {
          keep: (i) => i <= 1,
          transform: tf(rot(B4_THIGH, B4_HIP[0], B4_HIP[1]), mv(B4_HIP[0] - 774, B4_HIP[1] - 700)),
        },
        // round 5: both arms at full size. The right hand reaches across his chest and grips the
        // mane in front of him; the left hand holds his cap on, the arm reaching up past the back of his head (its length a
        // little foreshortened toward the viewer, its thickness and hand unscaled)
        arm_right: { transform: rot(B4_ARM, 738, 517.9) },
        arm_left: {
          transform: tf(
            mv(874, 517.9),
            "rotate(" + B4_CAP_ARM.deg + ")",
            "scale(1 " + B4_CAP_ARM.k + ")",
            mv(-874, -517.9),
          ),
          wrap: (i) =>
            i >= 3
              ? tf(mv(906, 690), "scale(1 " + f(1 / B4_CAP_ARM.k) + ")", mv(-906, -690))
              : undefined,
        },
        // a three-quarter turn back over his left shoulder: the face slides to the left side of
        // the head, the far ear tucks away behind it
        head: {
          transform: headT,
          wrap: (i) =>
            i === 3
              ? mv(-6, 0)
              : i >= 4 && i <= 18
                ? mv(-16, 0)
                : i === 0
                  ? mv(16, 0)
                  : i === 1
                    ? mv(-10, 0)
                    : undefined,
        },
        eyes_open: { transform: tf(headT, mv(-16, 0)), wrap: look(-8, -2) },
        face_worried: { transform: tf(headT, mv(-16, 0)) },
        accent: { transform: rot(-14, 806, 526) },
      },
    });
  const wolves =
    wolf("wolf_2", WOLF_STEP, "translate(1088 598.5) scale(0.8 0.92)", false) +
    wolf("wolf_1", WOLF_STEP, "translate(1059.2 598.5) scale(0.8 0.92)", true);
  // AC 6: the pack stays at least 40 units left of him, so he sits as far back as that allows
  const packX1 = boxIn(4, g("wolves", wolves), "wolves").x1;
  const t0 = place(seat[0], seat[1], 806, B4_SIT, JOHN_B4_S, 22);
  const jb = boxIn(4, johnB(t0), "carter");
  const carter = johnB(tf(mv(Math.max(0, packX1 + 44 - jb.x0), 0), t0));
  const strap = (d: string): string =>
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    C.rustLine +
    '" stroke-width="10" stroke-linecap="round"/>' +
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    C.rust +
    '" stroke-width="5" stroke-linecap="round"/>';
  const straps =
    strap("M822 896 C860 886 900 904 944 896 C984 888 1012 902 1050 896") +
    strap("M868 912 C904 904 940 918 986 910");
  return svgFile(
    4,
    [
      g("wolves", wolves),
      g("snow", familySnow(fam)),
      camp,
      fam.mira.svg,
      fam.lili.svg,
      fam.dani.svg,
      g("harness", straps),
      horse(HORSE_B4, horseT),
      carter,
    ].join("\n"),
  );
}
/** The transform of a node relative to the root (its ancestors' and its own), as a string. */
function chainT(e: ArtNode): string {
  const parts: string[] = [];
  for (let p: ArtNode | null = e.parent; p; p = p.parent)
    if (p.attrs["transform"]) parts.unshift(p.attrs["transform"]);
  return parts.join(" ");
}

// ---- beat 5: Mira wakes where the family lay; Lili kneels at her shoulder, Dani sits up
// ---- beat 5 (round 5 of the style gate): Lili and Dani kneel on both legs. Each leg is a new hose
// (data-new, the source leg's three trouser strokes and tones on a bent curve: thigh straight down
// from the hip to the knee on the snow, shin lying back along the snow), and the source boot turned
// so its toes point down into the snow behind the knee (sole to the back, heel up). Torso frontal,
// legs in profile, the far leg a little behind and higher, both attached under the coat.
type KneelLeg = { hip: Pt; knee: Pt; ankle: Pt };
/** The source boot's ankle opening (centre of its top edge) per leg. */
const BOOT_ANKLE: Record<"leg_left" | "leg_right", Pt> = {
  leg_left: [813, 774],
  leg_right: [786, 774],
};
/** A bent hose leg from a source leg's trouser strokes (figure coordinates); back: -1 left, 1 right. */
function kneelHose(
  file: string,
  leg: "leg_left" | "leg_right",
  k: KneelLeg,
  back: -1 | 1,
  kind: string,
): string {
  const node = findById(parseSvgTree(file), leg);
  const [hx, hy] = k.hip;
  const [kx, ky] = k.knee;
  const r = 16;
  const d =
    "M" +
    f(hx) +
    " " +
    f(hy) +
    " C" +
    f(hx) +
    " " +
    f(hy + (ky - hy) * 0.5) +
    " " +
    f(kx) +
    " " +
    f(ky - r * 1.6) +
    " " +
    f(kx) +
    " " +
    f(ky - r * 0.6) +
    " Q" +
    f(kx) +
    " " +
    f(ky) +
    " " +
    f(kx + back * r) +
    " " +
    f(ky) +
    " L" +
    f(k.ankle[0]) +
    " " +
    f(k.ankle[1]);
  const strokes = (node?.children ?? [])
    .slice(0, 3)
    .map((c) => file.slice(c.start, c.end).replace(/\sd="[^"]*"/, ' d="' + d + '"'))
    .join("");
  return dataNew(kind, strokes);
}
/** The transform that puts a source boot at the ankle, toes down, sole to the back. */
function kneelBootT(leg: "leg_left" | "leg_right", ankle: Pt, back: -1 | 1): string {
  const [ax, ay] = BOOT_ANKLE[leg];
  // the toe must point to the back before the turn: leg_left's toe points right, leg_right's left
  const toe = leg === "leg_left" ? 1 : -1;
  const mirror = toe === -back ? "" : "scale(-1 1)";
  return tf(mv(ankle[0], ankle[1]), rot(back === -1 ? 90 : -90, 0, 0), mirror, mv(-ax, -ay));
}
/** One kneeling leg: the part (its boot only, placed) and the new hose after it. */
function kneelPart(
  file: string,
  leg: "leg_left" | "leg_right",
  k: KneelLeg,
  back: -1 | 1,
): { opt: PartOpt; after: string } {
  return {
    opt: { keep: (i) => i >= 3, transform: kneelBootT(leg, k.ankle, back) },
    after: kneelHose(file, leg, k, back, "kneel_" + leg),
  };
}

function beat5(src: IntroSources): string {
  const fam = familyLying(src);
  const mid = (b: Box): number => (b.x0 + b.x1) / 2;
  // Mira as in round 2 (arms, dazed face), on her back with her head to the left on a small drift
  const headT = rot(30, 800, 488);
  const miraB = (t: string): string =>
    figure(src, {
      fig: "mira",
      transform: t,
      parts: [
        "leg_right",
        "leg_left",
        "arm_right",
        "body",
        "head",
        "accent",
        "eyes_open",
        "face_happy",
        "arm_left",
      ],
      opts: {
        leg_right: { transform: rot(-4, 782, 690) },
        leg_left: { transform: rot(6, 818, 690) },
        arm_right: { transform: rot(-24, 750, 522) },
        arm_left: { transform: rot(-10, 846, 524) },
        head: { transform: headT },
        accent: { transform: rot(6, 800, 488) },
        eyes_open: {
          transform: headT,
          wrap: (_i, l) =>
            isPupil(l) || isGlint(l) ? (/cx="7/.test(l) ? mv(3, -4) : mv(-3, -4)) : undefined,
        },
        face_happy: { transform: headT, keep: onlyBrows },
      },
      after: {
        face_happy:
          '<g transform="' +
          headT +
          '">' +
          dataNew(
            "dazed_mouth",
            '<path d="M792 466 C795 461 799 462 801 466 C803 470 807 470 809 465" fill="none" stroke="' +
              C.mouth +
              '" stroke-width="4" stroke-linecap="round"/>',
          ) +
          "</g>",
      },
    });
  const mira = fitFigure(
    miraB,
    "mira",
    place(0, 0, 800, 600, FIG, -84),
    { centre: mid(fam.mira.box) + FAM_B5_DX.mira },
    fam.mira.box.y1 + 6,
  );
  // Dani kneels where he lay, at Mira's head, facing her (his shins back to the left)
  const hatT = tf(mv(-10, 4), rot(-18, 800, 560));
  const daniFar = kneelPart(
    src.dani,
    "leg_right",
    { hip: [788, 744], knee: [786, 808], ankle: [728, 788] },
    -1,
  );
  const daniNear = kneelPart(
    src.dani,
    "leg_left",
    { hip: [812, 748], knee: [816, 818], ankle: [754, 806] },
    -1,
  );
  const daniB = (t: string): string =>
    figure(src, {
      fig: "dani",
      transform: t,
      parts: [
        "leg_right",
        "leg_left",
        "arm_right",
        "arm_left",
        "body",
        "head",
        "accent",
        "eyes_open",
        "face_neutral",
      ],
      opts: {
        // kneeling on both legs (round 5): far leg (right) first, near leg (left) over it
        leg_right: daniFar.opt,
        leg_left: daniNear.opt,
        accent: { transform: hatT },
        arm_right: { transform: rot(14, 770, 652) },
        arm_left: { transform: rot(-14, 830, 652) },
        eyes_open: { wrap: look(4, 4) },
      },
      after: { leg_right: daniFar.after, leg_left: daniNear.after },
    });
  const dani = fitFigure(
    daniB,
    "dani",
    place(0, 0, 800, 700, FIG, DANI_B5_TILT),
    { centre: mid(fam.dani.box) + FAM_B5_DX.dani },
    fam.dani.box.y1 - 4,
  );
  // Lili kneels behind Mira, worried, reaching toward her mother (her shins back to the right)
  const liliFar = kneelPart(
    src.lili,
    "leg_left",
    { hip: [812, 686], knee: [816, 762], ankle: [876, 744] },
    1,
  );
  const liliNear = kneelPart(
    src.lili,
    "leg_right",
    { hip: [788, 690], knee: [784, 774], ankle: [852, 764] },
    1,
  );
  const liliB = (t: string): string =>
    figure(src, {
      fig: "lili",
      transform: t,
      parts: [
        "leg_left",
        "leg_right",
        "arm_right",
        "body",
        "head",
        "accent",
        "eyes_open",
        "face_worried",
        "arm_left",
      ],
      opts: {
        // kneeling on both legs (round 5): far leg (left) first, near leg (right) over it
        leg_left: liliFar.opt,
        leg_right: liliNear.opt,
        arm_right: { transform: rot(LILI_B5_ARM, 770, 548) },
        arm_left: { transform: rot(-8, 830, 548) },
        eyes_open: { wrap: look(-5, 4) },
      },
      after: { leg_left: liliFar.after, leg_right: liliNear.after },
    });
  const lili = fitFigure(
    liliB,
    "lili",
    place(0, 0, 800, 640, FIG, -10),
    { centre: mid(fam.lili.box) + FAM_B5_DX.lili },
    fam.lili.box.y1 - 8,
  );
  // the stars circle round Mira's head
  const miraHeadT = tf(mira.t, headT);
  const head = at(miraHeadT, 800, 434); // the centre of the worn head
  // round 6 (owner: the stars are her symbol): a tight ring just round her head
  const stars = STAR_ANGLES.map((a, i) =>
    star(
      head[0] + Math.cos((a * Math.PI) / 180) * STAR_RING[0],
      head[1] + Math.sin((a * Math.PI) / 180) * STAR_RING[1] + STAR_RING[2],
      i % 2 ? 9 : 11,
      a,
    ),
  ).join("");
  // the drift that keeps her head a little raised, on its own bed, on the wheel's ground line
  const nape = at(miraHeadT, 800, 500);
  const x0 = nape[0] - 40;
  const x1 = nape[0] + 110;
  const top = Math.min(nape[1] + 6, G_LINE - 22);
  const pillowD =
    "M" +
    f(x0) +
    " " +
    f(G_LINE + 4) +
    " C" +
    f(x0 + 6) +
    " " +
    f(top + 14) +
    " " +
    f(x0 + 40) +
    " " +
    f(top) +
    " " +
    f(nape[0]) +
    " " +
    f(top) +
    " C" +
    f(x1 - 40) +
    " " +
    f(top) +
    " " +
    f(x1 - 4) +
    " " +
    f(top + 14) +
    " " +
    f(x1) +
    " " +
    f(G_LINE + 4) +
    " C" +
    f(x1 - 40) +
    " " +
    f(G_LINE + 8) +
    " " +
    f(x0 + 40) +
    " " +
    f(G_LINE + 8) +
    " " +
    f(x0) +
    " " +
    f(G_LINE + 4) +
    " Z";
  const pillow = drift(pillowD, true);
  const snow =
    wheelDrift() +
    bed(boxIn(5, g("d", pillow), "d"), 0.94, 0.5) +
    bed(mira.box) +
    bed(lili.box) +
    bed(dani.box) +
    pillow;
  return svgFile(
    5,
    [
      g("snow", snow),
      dani.svg,
      mira.svg,
      lili.svg,
      g("stars", stars, ' data-pivot="' + f(head[0]) + " " + f(head[1]) + '"'),
    ].join("\n"),
  );
}

export function buildIntro(src: IntroSources): Record<string, string> {
  return {
    "beat_1.svg": beat1(src),
    "beat_2.svg": beat2(src),
    "beat_3.svg": beat3(src),
    "beat_4.svg": beat4(src),
    "beat_5.svg": beat5(src),
  };
}

function main(args: string[]): void {
  const src = introSources();
  const dir = resolve(ROOT, INTRO_DIR);
  if (!args.includes("--check")) {
    for (const [name, text] of Object.entries(buildIntro(src))) {
      writeFileSync(resolve(dir, name), text);
      console.log("wrote " + INTRO_DIR + "/" + name + " (" + text.length + " B)");
    }
  }
  const problems = checkIntroDir(readdirSync(dir));
  for (const name of INTRO_FILES) {
    const path = resolve(dir, name);
    if (!existsSync(path)) continue;
    const text = readFileSync(path, "utf8");
    const beat3 = resolve(dir, "beat_3.svg");
    const withBeat3 = existsSync(beat3) ? { ...src, beat3: readFileSync(beat3, "utf8") } : src;
    problems.push(...checkIntroBeat(name, text, withBeat3));
    if (args.includes("--check")) for (const l of introReport(name, text)) console.log(l);
  }
  for (const p of problems) console.log(p.rule + "  " + p.where + "  " + p.message);
  console.log(problems.length ? problems.length + " problem(s)" : "intro stills: no problem");
  process.exitCode = problems.length ? 1 : 0;
}

const entry = process.argv[1];
if (entry && resolve(entry).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main(process.argv.slice(2));
}
