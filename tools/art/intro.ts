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
/** Standing, facing right, setting off: one foreleg lifted, tail streaming, ears up: box x -2 to 59, y -130 to 0. */
const WOLF_STEP = [
  limb([8, -56], [1, -36], 6.5, 3),
  ell(1.5, -35, 3.5, 3),
  limb([10, -46], [8, 0], 5, 4),
  limb([17, -46], [19, 0], 4.5, 4),
  ell(11, -52, 10, 12),
  ell(20, -64, 16, 12, -12),
  limb([33, -62], [33, 0], 5, 4),
  limb([39, -64], [48, -50], 4.5, 4),
  limb([48, -50], [47, -36], 4, 3.5),
  ell(47.5, -35.5, 4, 3),
  ell(33, -72, 14, 15),
  ring([
    [20, -108],
    [40, -112],
    [45, -84],
    [20, -80],
  ]),
  tuft([20, -104], [12, -100], [19, -95]),
  tuft([19, -96], [11, -90], [19, -87]),
  tuft([43, -96], [49, -90], [43, -88]),
  tuft([44, -88], [50, -80], [43, -79]),
  ring([
    [26, -112],
    [28, -130],
    [34, -114],
  ]),
  ring([
    [32, -114],
    [36, -128],
    [40, -110],
  ]),
  ell(34, -106, 9.5, 9),
  limb([36, -106], [56, -101], 6.2, 3.2),
  ell(56, -101.4, 3.2, 3.2),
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
const CART1 = "translate(-45 0)";
const CART2_PIVOT: [number, number] = [620, 875];
const CART2 = "translate(50 48) rotate(-22 620 875)";
const SHAFT_PIVOT: [number, number] = [1018, 680];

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
  const carter = figure(src, {
    fig: "carter",
    transform: seatT(cartT, "carter", beat === 1 ? 8 : -16),
    parts: [
      "arm_right",
      "arm_left",
      "body",
      "head",
      "accent",
      "eyes_open",
      beat === 1 ? "face_neutral" : "face_worried",
    ],
    opts: {
      arm_right: { transform: rot(beat === 1 ? -40 : -50, 738, 517.9) },
      arm_left: { transform: rot(beat === 1 ? -50 : -30, 874, 517.9) },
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
  const horseT = "translate(1064 872) scale(0.86)";
  const [dani, lili, mira, carter] = riders(src, CART1, 1);
  const nose = horsePoint(pose, horseT, 392, -205, "head");
  const mouth = horsePoint(pose, horseT, 368, -200, "head");
  const collar = horsePoint(pose, "translate(1064 872) scale(0.86)", 250, -150, "body");
  const handR = riderPoint(CART1, "carter", 8, 760, 600);
  const snow =
    drift(
      "M880 878 C900 856 940 846 980 850 C1020 852 1060 862 1084 880 C1040 884 940 886 880 878 Z",
    ) +
    drift("M560 886 C600 874 660 872 700 884 C660 892 600 892 560 886 Z", true) +
    puff(nose[0] + 22, nose[1] - 4, 14) +
    flake(...riderPoint(CART1, "dani", -4, 806, 560, DANI_HEAD_B1), 7);
  const harness =
    '<path d="M' +
    f(collar[0] - 10) +
    " " +
    f(collar[1] - 50) +
    " C" +
    f(collar[0] + 30) +
    " " +
    f(collar[1] - 40) +
    " " +
    f(collar[0] + 34) +
    " " +
    f(collar[1] + 30) +
    " " +
    f(collar[0] + 4) +
    " " +
    f(collar[1] + 50) +
    '" fill="none" stroke="' +
    C.rustLine +
    '" stroke-width="22" stroke-linecap="round"/>' +
    '<path d="M' +
    f(collar[0] - 10) +
    " " +
    f(collar[1] - 50) +
    " C" +
    f(collar[0] + 30) +
    " " +
    f(collar[1] - 40) +
    " " +
    f(collar[0] + 34) +
    " " +
    f(collar[1] + 30) +
    " " +
    f(collar[0] + 4) +
    " " +
    f(collar[1] + 50) +
    '" fill="none" stroke="' +
    C.rust +
    '" stroke-width="14" stroke-linecap="round"/>' +
    '<path d="M' +
    f(mouth[0]) +
    " " +
    f(mouth[1]) +
    " C" +
    f(mouth[0] - 80) +
    " " +
    f(mouth[1] + 90) +
    " " +
    f(handR[0] + 80) +
    " " +
    f(handR[1] + 60) +
    " " +
    f(handR[0]) +
    " " +
    f(handR[1]) +
    '" fill="none" stroke="' +
    C.rustLine +
    '" stroke-width="4" stroke-linecap="round"/>';
  const cart = g(
    "cart",
    cartChild(src, "tarp") + cartChild(src, "rope"),
    ' transform="' + CART1 + '" data-pivot="0 0"',
  );
  const front = g(
    "cart_front",
    cartChild(src, "trunk") +
      cartChild(src, "cart_body") +
      cartChild(src, "wheels") +
      cartChild(src, "lantern") +
      cartChild(src, "shafts", rot(-16, SHAFT_PIVOT[0], SHAFT_PIVOT[1])),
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
  const horseT = "translate(1058 872) scale(0.86)";
  const [dani, lili, mira, carter] = riders(src, CART2, 2);
  const collar = horsePoint(pose, horseT, 250, -150, "body");
  const mouth = horsePoint(pose, horseT, 368, -200, "head");
  const hand = riderPoint(CART2, "carter", -16, 760, 600);
  const pv = ' data-pivot="' + CART2_PIVOT.join(" ") + '"';
  const cart = g(
    "cart",
    cartChild(src, "tarp", rot(-8, 600, 640)) + cartChild(src, "rope", rot(-8, 600, 640)),
    ' transform="' + CART2 + '"' + pv,
  );
  const front = g(
    "cart_front",
    cartChild(src, "trunk", tf(mv(-26, -6), rot(-10, 948, 651))) +
      cartChild(src, "cart_body") +
      cartChild(src, "wheels") +
      cartChild(src, "lantern", rot(10, 1046, 667)) +
      cartChild(src, "shafts", rot(18, SHAFT_PIVOT[0], SHAFT_PIVOT[1])),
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
  const harness =
    '<path d="M' +
    f(collar[0] - 10) +
    " " +
    f(collar[1] - 50) +
    " C" +
    f(collar[0] + 30) +
    " " +
    f(collar[1] - 40) +
    " " +
    f(collar[0] + 34) +
    " " +
    f(collar[1] + 30) +
    " " +
    f(collar[0] + 4) +
    " " +
    f(collar[1] + 50) +
    '" fill="none" stroke="' +
    C.rustLine +
    '" stroke-width="22" stroke-linecap="round"/>' +
    '<path d="M' +
    f(collar[0] - 10) +
    " " +
    f(collar[1] - 50) +
    " C" +
    f(collar[0] + 30) +
    " " +
    f(collar[1] - 40) +
    " " +
    f(collar[0] + 34) +
    " " +
    f(collar[1] + 30) +
    " " +
    f(collar[0] + 4) +
    " " +
    f(collar[1] + 50) +
    '" fill="none" stroke="' +
    C.rust +
    '" stroke-width="14" stroke-linecap="round"/>' +
    '<path d="M' +
    f(mouth[0]) +
    " " +
    f(mouth[1]) +
    " L" +
    f(hand[0]) +
    " " +
    f(hand[1]) +
    '" fill="none" stroke="' +
    C.rustLine +
    '" stroke-width="4" stroke-linecap="round"/>';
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
    ].join("\n"),
  );
}

// ---- old John's arms in beat 3 (AC 19): a new hose from the shoulder (carter.svg's three arm
// strokes and tones) in data-new, and carter.svg's own hand paths moved to the new wrist by a transform.
const ARM = {
  right: { shoulder: [738, 517.9] as Pt, wrist: [708, 664] as Pt, endDeg: 84.8 },
  left: { shoulder: [874, 517.9] as Pt, wrist: [904, 664] as Pt, endDeg: 95.2 },
};
const invert = (m: Matrix): Matrix => {
  const [a, b, c, d, e, g2] = m;
  const det = a * d - b * c;
  return [d / det, -b / det, -c / det, a / det, (c * g2 - d * e) / det, (b * e - a * g2) / det];
};
/** A hose arm in figure coordinates whose wrist and two control points are given on the board. */
function hoseArm(
  figT: string,
  side: keyof typeof ARM,
  kind: string,
  c1: Pt,
  c2: Pt,
  wrist: Pt,
): { hose: string; hand: string } {
  const inv = invert(parseTransform(figT));
  const loc = (p: Pt): Pt => applyMatrix(inv, p[0], p[1]);
  const a = ARM[side];
  const [k1, k2, w] = [loc(c1), loc(c2), loc(wrist)];
  const d =
    "M" +
    f(a.shoulder[0]) +
    " " +
    f(a.shoulder[1]) +
    " C" +
    f(k1[0]) +
    " " +
    f(k1[1]) +
    " " +
    f(k2[0]) +
    " " +
    f(k2[1]) +
    " " +
    f(w[0]) +
    " " +
    f(w[1]);
  const hose = dataNew(
    kind,
    [
      ["#FFD166", 44],
      ["#211933", 38],
      ["#2E2347", 26],
    ]
      .map(
        ([c, sw]) =>
          '<path d="' +
          d +
          '" fill="none" stroke="' +
          c +
          '" stroke-width="' +
          sw +
          '" stroke-linecap="round"/>',
      )
      .join(""),
  );
  const endDeg = (Math.atan2(w[1] - k2[1], w[0] - k2[0]) * 180) / Math.PI;
  const hand = tf(
    mv(w[0] - a.wrist[0], w[1] - a.wrist[1]),
    rot(endDeg - a.endDeg, a.wrist[0], a.wrist[1]),
  );
  return { hose, hand };
}

const JOHN_B3 = place(800, 884, 806, 806, FIG, -4);
function beat3(src: IntroSources): string {
  const pose: HorsePose = { neck: 30, head: 14, ears: 46, legs: [4, -6, -4, 8], tail: -14 };
  const horseT = "translate(1062 872) scale(0.86)";
  const collar = horsePoint(pose, horseT, 250, -150, "body");
  // the right arm reaches up to the tarp, the left hand rests on the lower edge of the side board
  const reach = hoseArm(JOHN_B3, "right", "arm_hand_reach", [738, 690], [722, 668], [706, 650]);
  const rest = hoseArm(JOHN_B3, "left", "arm_hand_on_cart", [866, 726], [884, 742], [890, 752]);
  const hands = (h: string): PartOpt => ({ keep: (i) => i >= 3, wrap: () => h });
  const carter = figure(src, {
    fig: "carter",
    transform: JOHN_B3,
    parts: [
      "leg_right",
      "leg_left",
      "arm_right",
      "arm_left",
      "body",
      "head",
      "accent",
      "eyes_open",
      "face_worried",
    ],
    opts: {
      leg_right: { transform: rot(10, 774, 700) },
      leg_left: { transform: rot(-6, 838, 700) },
      arm_right: hands(reach.hand),
      arm_left: hands(rest.hand),
      head: {
        transform: rot(14, 806, 526),
        wrap: (i) => (i >= 19 ? rot(12, 806, 440) : undefined),
      },
      eyes_open: { transform: rot(14, 806, 526), wrap: look(5, -3) },
      face_worried: { transform: rot(14, 806, 526) },
      accent: { transform: rot(4, 806, 526) },
    },
    after: { leg_left: reach.hose, arm_right: rest.hose },
  });
  // the howler sits behind, mirrored so its head rises clear on the right; the near wolf stares at John
  const wolves =
    wolf("wolf_2", WOLF_HOWL, "translate(1137.5 600) scale(-0.8 0.84)", false) +
    wolf("wolf_1", WOLF_SIT, "translate(1059 600) scale(0.84 0.95)", true);
  const strap = (c: string, w: number): string =>
    '<path d="M' +
    f(collar[0] - 10) +
    " " +
    f(collar[1] - 50) +
    " C" +
    f(collar[0] + 30) +
    " " +
    f(collar[1] - 40) +
    " " +
    f(collar[0] + 34) +
    " " +
    f(collar[1] + 30) +
    " " +
    f(collar[0] + 4) +
    " " +
    f(collar[1] + 50) +
    '" fill="none" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" stroke-linecap="round"/>';
  return svgFile(
    3,
    [
      g("wolves", wolves),
      horse(pose, horseT),
      campCart(src),
      g("harness", strap(C.rustLine, 22) + strap(C.rust, 14)),
      carter,
    ].join("\n"),
  );
}

// beat 4: the horse rides off by depth but stays a full-sized horse (AC 7: at least 70 percent of
// its beat 3 box), old John bigger than the 0.64 figure scale, low on the horse, looking back
const HORSE_B4: HorsePose = { neck: 6, head: -2, ears: 44, legs: [40, -34, 30, -46], tail: -38 };
const HORSE_B4_T = "translate(879 858) scale(0.645)";
const JOHN_B4_S = 0.4;
function beat4(src: IntroSources): string {
  const seat = horsePoint(HORSE_B4, HORSE_B4_T, 186, -184, "body");
  const carter = figure(src, {
    fig: "carter",
    transform: place(seat[0], seat[1], 806, 700, JOHN_B4_S, 28),
    parts: [
      "leg_right",
      "arm_right",
      "body",
      "accent",
      "head",
      "eyes_open",
      "face_worried",
      "arm_left",
      "leg_left",
    ],
    opts: {
      leg_right: { transform: rot(46, 774, 700) },
      leg_left: { transform: rot(-40, 838, 700) },
      arm_right: { transform: rot(-58, 738, 517.9) },
      arm_left: { transform: tf(mv(874, 517.9), "rotate(162)", "scale(0.6)", mv(-874, -517.9)) },
      head: { transform: rot(-40, 806, 526) },
      eyes_open: { transform: rot(-40, 806, 526), wrap: look(-6, 1) },
      face_worried: { transform: rot(-40, 806, 526) },
      accent: { transform: rot(-16, 806, 526) },
    },
  });
  const wolves =
    wolf("wolf_2", WOLF_STEP, "translate(1093 604) scale(0.72 0.86)", false) +
    wolf("wolf_1", WOLF_STEP, "translate(1061 600) scale(0.82 1)", true);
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
    strap("M822 884 C860 874 900 892 944 884 C984 876 1012 890 1050 884") +
    strap("M868 904 C904 896 940 910 986 902");
  const hoof = horsePoint(HORSE_B4, HORSE_B4_T, 70, 0, "body");
  const snow = puff(hoof[0] - 20, 852, 9) + puff(hoof[0] - 40, 846, 6);
  return svgFile(
    4,
    [
      g("wolves", wolves),
      campCart(src),
      g("harness", straps),
      g("snow", snow),
      horse(HORSE_B4, HORSE_B4_T),
      carter,
    ].join("\n"),
  );
}

/** A flat snow bed under a thing (AC 18): at most 14 units tall, wider than 70 percent of it, its bottom edge inside. */
const bed = (b: Box, share = 0.86): string => {
  const cx = (b.x0 + b.x1) / 2;
  const rx = ((b.x1 - b.x0) * share) / 2;
  return '<path d="' + ell(cx, b.y1 - 1, rx, 5.5) + '" fill="' + C.bed + '"/>';
};
/** A low snow cap on a hat or a shoulder: flat (at most 14 units tall), so it is no heap. */
const cap = (x: number, y: number, w: number): string =>
  '<path d="M' +
  f(x - w / 2) +
  " " +
  f(y) +
  " C" +
  f(x - w / 2) +
  " " +
  f(y - 7) +
  " " +
  f(x - w / 6) +
  " " +
  f(y - 9) +
  " " +
  f(x) +
  " " +
  f(y - 7) +
  " C" +
  f(x + w / 6) +
  " " +
  f(y - 10) +
  " " +
  f(x + w / 2) +
  " " +
  f(y - 7) +
  " " +
  f(x + w / 2) +
  " " +
  f(y) +
  ' Z" fill="' +
  C.frost +
  '" stroke="' +
  C.snowLine +
  '" stroke-width="3" stroke-linejoin="round"/>';
const boxOf = (svg: string, id: string): Box => {
  const b = groupBox(svgFile(5, svg), id);
  if (!b) throw new Error("beat 5: " + id + " draws nothing");
  return b;
};

const MIRA_B5 = place(740, 800, 800, 600, FIG, -84);
function beat5(src: IntroSources): string {
  const headT = rot(30, 800, 488);
  const mira = figure(src, {
    fig: "mira",
    transform: MIRA_B5,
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
  const liliT = place(624, 708, 800, 640, FIG, 10);
  const lili = figure(src, {
    fig: "lili",
    transform: liliT,
    parts: ["arm_right", "body", "head", "accent", "eyes_open", "face_worried", "arm_left"],
    opts: {
      arm_right: { transform: rot(8, 770, 548) },
      arm_left: { transform: rot(-34, 830, 548) },
      eyes_open: { wrap: look(4, 4) },
    },
  });
  const daniT = place(906, 730, 800, 700, FIG, -8);
  const hatT = tf(mv(-10, 4), rot(-18, 800, 560));
  const dani = figure(src, {
    fig: "dani",
    transform: daniT,
    parts: ["arm_right", "arm_left", "body", "head", "accent", "eyes_open", "face_neutral"],
    opts: {
      accent: { transform: hatT },
      arm_right: { transform: rot(14, 770, 652) },
      arm_left: { transform: rot(-14, 830, 652) },
      eyes_open: { wrap: look(-4, 2) },
    },
  });
  const head = at(tf(MIRA_B5, headT), 800, 400);
  const stars = [0, 72, 144, 216, 288]
    .map((a, i) =>
      star(
        head[0] + Math.cos(((a + 20) * Math.PI) / 180) * 72,
        head[1] + Math.sin(((a + 20) * Math.PI) / 180) * 26 - 34,
        i % 2 ? 10 : 13,
        a,
      ),
    )
    .join("");
  const hat = at(tf(daniT, hatT), 800, 512);
  const driftA = drift(
    "M548 834 C560 796 610 772 660 780 C700 786 720 806 732 834 C680 842 600 842 548 834 Z",
    true,
  );
  const driftB = drift(
    "M842 778 C858 750 904 740 948 748 C984 756 1000 772 990 784 C950 792 874 792 842 778 Z",
  );
  // AC 18: every figure and every heap rests on a flat snow bed (its bottom edge lies inside the bed)
  const beds = [
    boxOf(g("d", driftA), "d"),
    boxOf(g("d", driftB), "d"),
    boxOf(mira, "mira"),
    boxOf(lili, "lili"),
    boxOf(dani, "dani"),
  ]
    .map((b) => bed(b))
    .join("");
  const snow =
    beds +
    driftA +
    driftB +
    cap(hat[0] + 2, hat[1] - 2, 30) +
    cap(at(liliT, 760, 545)[0], at(liliT, 760, 545)[1] + 3, 18) +
    cap(at(daniT, 750, 668)[0], at(daniT, 750, 668)[1] + 3, 16);
  return svgFile(
    5,
    [
      lili,
      dani,
      g("snow", snow),
      mira,
      g("stars", stars, ' data-pivot="' + f(head[0]) + " " + f(head[1] - 34) + '"'),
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
