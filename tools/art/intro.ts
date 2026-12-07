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
  parseSvgTree,
  parseTransform,
  type ArtNode,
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
  wolfLine: shade(B("night_slate")),
  snow: B("ash"),
  snowLine: shade(B("ash")),
  frost: B("frost"),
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
const wolfPath = (id: string, d: string, transform: string): string =>
  '<path id="' +
  id +
  '" transform="' +
  transform +
  '" d="' +
  d +
  '" fill="' +
  C.wolf +
  '" stroke="' +
  C.wolfLine +
  '" stroke-width="2" stroke-linejoin="round"/>';
/** Sitting, head raised to howl, facing right: box x 0 to 47, y -100 to 0. */
const WOLF_HOWL =
  "M0 -2 C2 -10 10 -12 14 -10 C12 -24 14 -40 22 -50 C26 -58 28 -66 28 -74 L26 -98 L33 -88 C37 -90 41 -94 47 -100 L47 -95 C44 -90 41 -86 40 -82 C42 -76 44 -72 41 -66 C44 -62 43 -56 40 -52 C41 -40 42 -26 43 -8 L44 0 L38 0 L37 -12 L35 0 L29 0 C28 -4 24 -6 20 -4 L20 0 L12 0 C10 -3 6 -3 4 -1 Z";
/** Standing, head up toward the cart's far side, tail down, facing right: box x -4 to 57, y -78 to 0. */
const WOLF_STAND =
  "M12 -46 C22 -50 32 -50 38 -50 C40 -58 42 -64 44 -66 L44 -78 L49 -69 C52 -68 55 -66 57 -62 L56 -59 C53 -58 50 -56 48 -52 C48 -46 48 -42 47 -38 L48 0 L43 0 L42 -26 L39 0 L34 0 L35 -30 C30 -29 24 -29 20 -31 L19 0 L14 0 L13 -24 L10 0 L5 0 L8 -34 C6 -32 0 -30 -4 -24 C-4 -32 2 -42 12 -46 Z";
/** Loping away to the right, head up, tail streaming back: box x -4 to 57, y -78 to 0. */
const WOLF_LOPE =
  "M12 -46 C22 -50 32 -50 38 -50 C40 -58 42 -64 44 -66 L44 -78 L49 -69 C52 -68 55 -66 57 -62 L56 -59 C53 -58 50 -56 48 -52 C48 -46 48 -42 47 -38 C51 -28 54 -16 57 -4 L53 -2 C49 -14 45 -24 41 -30 C34 -29 26 -29 20 -31 C16 -20 10 -10 4 -1 L1 -4 C5 -14 8 -24 10 -34 C6 -32 0 -30 -4 -24 C-4 -32 2 -42 12 -46 Z";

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

function beat3(src: IntroSources): string {
  const pose: HorsePose = { neck: 30, head: 14, ears: 46, legs: [4, -6, -4, 8], tail: 18 };
  const horseT = "translate(1078 872) scale(0.86)";
  const collar = horsePoint(pose, horseT, 250, -150, "body");
  const carter = figure(src, {
    fig: "carter",
    transform: place(940, 884, 806, 806, FIG, -6),
    parts: [
      "leg_right",
      "leg_left",
      "arm_left",
      "body",
      "head",
      "accent",
      "eyes_open",
      "face_worried",
      "arm_right",
    ],
    opts: {
      leg_right: { transform: rot(12, 774, 700) },
      leg_left: { transform: rot(-6, 838, 700) },
      arm_right: { transform: rot(105, 738, 517.9) },
      arm_left: { transform: rot(30, 874, 517.9) },
      head: {
        transform: rot(14, 806, 526),
        wrap: (i) => (i >= 19 ? rot(12, 806, 440) : undefined),
      },
      eyes_open: { transform: rot(14, 806, 526), wrap: look(5, -2) },
      face_worried: { transform: rot(14, 806, 526) },
      accent: { transform: rot(4, 806, 526) },
    },
  });
  const wolves = g(
    "wolves",
    wolfPath("wolf_1", WOLF_HOWL, "translate(1058 600)") +
      wolfPath("wolf_2", WOLF_STAND, "translate(1090 601) scale(0.8 0.98)"),
  );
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
    '" stroke-width="14" stroke-linecap="round"/>';
  return svgFile(
    3,
    [
      g("wolves", wolves.replace(/^<g id="wolves">|<\/g>$/g, "")),
      horse(pose, horseT),
      g("cart", "").replace(/.*/, campCart(src)),
      g("harness", harness),
      carter,
    ].join("\n"),
  );
}

function beat4(src: IntroSources): string {
  const pose: HorsePose = { neck: 40, head: 0, ears: 40, legs: [40, -40, 30, -50], tail: -30 };
  const s = 0.425;
  const horseT = "translate(964 776) scale(" + s + ")";
  const carter = figure(src, {
    fig: "carter",
    transform: place(994, 676, 806, 700, 0.3, 24),
    parts: [
      "leg_right",
      "leg_left",
      "arm_right",
      "body",
      "accent",
      "head",
      "eyes_open",
      "face_worried",
      "arm_left",
    ],
    opts: {
      leg_right: { transform: rot(40, 774, 700) },
      leg_left: { transform: rot(-50, 838, 700) },
      arm_right: { transform: rot(-60, 738, 517.9) },
      arm_left: { transform: tf(mv(874, 517.9), "rotate(160)", "scale(0.62)", mv(-874, -517.9)) },
      head: { transform: rot(-40, 806, 526) },
      eyes_open: { transform: rot(-40, 806, 526), wrap: look(-6, 0) },
      face_worried: { transform: rot(-40, 806, 526) },
      accent: { transform: rot(-14, 806, 526) },
    },
  });
  const wolves =
    wolfPath("wolf_1", WOLF_LOPE, "translate(1061 602) scale(0.82 1.15)") +
    wolfPath("wolf_2", WOLF_LOPE, "translate(1091 602) scale(0.8 0.96)");
  const straps =
    '<path d="M1040 806 C1080 798 1120 812 1160 804 C1190 798 1210 808 1230 812" fill="none" stroke="' +
    C.rustLine +
    '" stroke-width="10" stroke-linecap="round"/>' +
    '<path d="M1040 806 C1080 798 1120 812 1160 804 C1190 798 1210 808 1230 812" fill="none" stroke="' +
    C.rust +
    '" stroke-width="5" stroke-linecap="round"/>' +
    '<path d="M1100 830 C1140 822 1170 834 1210 826" fill="none" stroke="' +
    C.rustLine +
    '" stroke-width="10" stroke-linecap="round"/>' +
    '<path d="M1100 830 C1140 822 1170 834 1210 826" fill="none" stroke="' +
    C.rust +
    '" stroke-width="5" stroke-linecap="round"/>';
  const snow = puff(1000, 778, 10) + puff(976, 770, 7);
  return svgFile(
    4,
    [
      g("wolves", wolves),
      campCart(src),
      g("harness", straps),
      g("snow", snow),
      horse(pose, horseT),
      carter,
    ].join("\n"),
  );
}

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
  const snow =
    drift(
      "M548 834 C560 796 610 772 660 780 C700 786 720 806 732 834 C680 842 600 842 548 834 Z",
      true,
    ) +
    drift(
      "M842 778 C858 750 904 740 948 748 C984 756 1000 772 990 784 C950 792 874 792 842 778 Z",
    ) +
    puff(hat[0] + 2, hat[1] - 4, 15) +
    puff(at(liliT, 760, 545)[0], at(liliT, 760, 545)[1], 9) +
    puff(at(daniT, 750, 668)[0], at(daniT, 750, 668)[1], 8);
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
    problems.push(...checkIntroBeat(name, text, src));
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
