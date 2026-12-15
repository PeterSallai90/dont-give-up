// Pure helpers for the art tools (no I/O, testable in Node). See tools/art/README.md.
import { LOOKS, lookGroupVisibility, type Look } from "../../src/game/character-look";
import { gzipSync } from "node:zlib";

export const PALETTE: Record<string, string> = {
  night: "#1B1430",
  deepShadow: "#2E2347",
  snow: "#F4E9D8",
  warmLight: "#FFD166",
  fire: "#F77F00",
  brick: "#D62828",
  friendlyGreen: "#5FAD56",
  coldBlue: "#4D9DE0",
  skinFamily: "#E8B98F",
  skinJohn: "#C68B5E",
};

export type Hsl = { h: number; s: number; l: number };

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m || !m[1]) throw new Error(`not a 6-digit hex colour: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number): string =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

export function rgbToHsl(r: number, g: number, b: number): Hsl {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === R) h = ((G - B) / d) % 6;
  else if (max === G) h = (B - R) / d + 2;
  else h = (R - G) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

export function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const sector = Math.floor(h / 60) % 6;
  const table: [number, number, number][] = [
    [c, x, 0],
    [x, c, 0],
    [0, c, x],
    [0, x, c],
    [x, 0, c],
    [c, 0, x],
  ];
  const [r, g, b] = table[sector] ?? [0, 0, 0];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

/** Same hue and saturation, lightness times `factor` (default 0.72). Never pure black. */
export function darkerShade(hex: string, factor = 0.72): string {
  const hsl = rgbToHsl(...hexToRgb(hex));
  const out = rgbToHex(...hslToRgb({ ...hsl, l: Math.max(0.04, hsl.l * factor) }));
  return out === "#000000" ? "#0A0A0A" : out;
}

export function gzipBytes(data: string | Uint8Array): number {
  return gzipSync(data, { level: 9 }).length;
}

/** Replaces every XML comment with spaces and keeps newlines, so positions do not shift. */
export function blankComments(svg: string): string {
  return svg.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " "));
}

/** All distinct 6-digit hex colours in a text, upper-case. 3-digit forms are expanded. */
export function extractHexes(svg: string): string[] {
  const found = new Set<string>();
  for (const m of blankComments(svg).matchAll(
    /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g,
  )) {
    let h = m[1] ?? "";
    if (h.length === 3) h = [...h].map((ch) => ch + ch).join("");
    found.add("#" + h.toUpperCase());
  }
  return [...found].sort();
}

export type GroupInfo = { id: string; pivot: string | null; hidden: boolean };
export type GroupReport = {
  groups: GroupInfo[];
  missing: string[];
  /** Required-pivot groups that exist but have no data-pivot. */
  noPivot: string[];
  /** Must-start-hidden groups that exist but lack display="none". */
  notHidden: string[];
  imageElements: number;
  duplicates: string[];
};

/** Lists <g id="..."> groups, checks required ids, and counts <image elements (embedded raster). */
export type GroupRules = { pivot?: string[]; hidden?: string[] };

/** The #20 group contract per file name. Humans: mira, lili, dani, carter. Patch: dog. */
const COMMON = [
  "body",
  "head",
  "eyes_open",
  "eyes_closed",
  "face_neutral",
  "face_happy",
  "face_worried",
];
const COMMON_HIDDEN = ["eyes_closed", "face_happy", "face_worried"];
const HUMAN_LIMBS = ["arm_left", "arm_right", "leg_left", "leg_right"];
const DOG_LEGS = ["leg_front_left", "leg_front_right", "leg_back_left", "leg_back_right"];
export const CONTRACTS: Record<string, { required: string[] } & GroupRules> = Object.fromEntries(
  ["mira", "lili", "dani", "carter"].map((id) => [
    id,
    {
      required: [...COMMON, "accent", ...HUMAN_LIMBS],
      pivot: HUMAN_LIMBS,
      hidden: COMMON_HIDDEN,
    },
  ]),
);
CONTRACTS["dog"] = {
  required: [...COMMON, ...DOG_LEGS, "ears_up", "ears_down", "tail", "collar"],
  pivot: DOG_LEGS,
  hidden: [...COMMON_HIDDEN, "ears_down", "collar"],
};

CONTRACTS["cart"] = {
  required: ["cart_body", "wheels", "shafts", "tarp", "rope", "lantern", "trunk", "tag"],
};

/** WCAG relative luminance (0 to 1) of an sRGB colour given as 0 to 255 channels. */
export function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (v: number): number => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Share of RGBA pixels whose relative luminance passes `keep`. */
function luminanceShare(rgba: Uint8ClampedArray, keep: (y: number) => boolean): number {
  const n = Math.floor(rgba.length / 4);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const y = relativeLuminance(
      rgba[i * 4] as number,
      rgba[i * 4 + 1] as number,
      rgba[i * 4 + 2] as number,
    );
    if (keep(y)) count++;
  }
  return n === 0 ? 0 : count / n;
}

/** Share of pixels whose WCAG relative luminance is strictly below `maxLuminance` (default 0.10). */
export function darkShare(rgba: Uint8ClampedArray, maxLuminance = 0.1): number {
  return luminanceShare(rgba, (y) => y < maxLuminance);
}

/**
 * Share of pixels whose WCAG relative luminance is strictly above `minLuminance` (default 0.35):
 * the core readability of #65 AC 7 (preview.ts --readout).
 */
export function brightShare(rgba: Uint8ClampedArray, minLuminance = 0.35): number {
  return luminanceShare(rgba, (y) => y > minLuminance);
}

export function checkGroups(
  svg: string,
  required: string[] = [],
  rules: GroupRules = {},
): GroupReport {
  const groups: GroupInfo[] = [];
  for (const m of svg.matchAll(/<g\b([^>]*)>/g)) {
    const attrs = m[1] ?? "";
    const id = /\bid\s*=\s*"([^"]*)"/.exec(attrs)?.[1];
    if (!id) continue;
    groups.push({
      id,
      pivot: /\bdata-pivot\s*=\s*"([^"]*)"/.exec(attrs)?.[1] ?? null,
      hidden: /\bdisplay\s*=\s*"none"/.test(attrs),
    });
  }
  const ids = groups.map((g) => g.id);
  return {
    groups,
    missing: required.filter((r) => !ids.includes(r)),
    noPivot: (rules.pivot ?? []).filter((r) => groups.some((g) => g.id === r && !g.pivot)),
    notHidden: (rules.hidden ?? []).filter((r) => groups.some((g) => g.id === r && !g.hidden)),
    imageElements: (svg.match(/<image\b/g) ?? []).length,
    duplicates: ids.filter((id, i) => ids.indexOf(id) !== i),
  };
}

/** Height as a percentage of a reference height. */
export function heightRatioPercent(height: number, reference: number): number {
  if (reference <= 0) throw new Error("reference height must be positive");
  return (height / reference) * 100;
}

/** Height from the lowest set row of `full` (the feet line) to the top of `part` (same size). */
export function heightFromFeetToTop(full: Mask, part: Mask): number {
  const f = maskBox(full);
  const p = maskBox(part);
  if (!f || !p) return 0;
  return f.y1 - p.y0 + 1;
}

export type Mask = { w: number; h: number; data: Uint8Array };

/** Bounding box of set pixels, or null for an empty mask. */
export function maskBox(m: Mask): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = m.w;
  let y0 = m.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      if (m.data[y * m.w + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

export function maskHeight(m: Mask): number {
  const b = maskBox(m);
  return b ? b.y1 - b.y0 + 1 : 0;
}

/**
 * Silhouette difference = |A xor B| / |A or B| (0 = identical, 1 = no overlap). Both masks are
 * aligned at bottom-centre of their bounding boxes (feet on the same line), so it measures shape,
 * not position.
 */
export function silhouetteDifference(a: Mask, b: Mask): number {
  const ba = maskBox(a);
  const bb = maskBox(b);
  if (!ba || !bb) throw new Error("empty silhouette");
  const cx = (box: { x0: number; x1: number }): number => Math.round((box.x0 + box.x1) / 2);
  const dx = cx(ba) - cx(bb);
  const dy = ba.y1 - bb.y1;
  let union = 0;
  let inter = 0;
  const w = Math.max(a.w, b.w) + Math.abs(dx);
  const h = Math.max(a.h, b.h) + Math.abs(dy);
  const at = (m: Mask, x: number, y: number): number =>
    x >= 0 && y >= 0 && x < m.w && y < m.h ? (m.data[y * m.w + x] ? 1 : 0) : 0;
  for (let y = -h; y < h; y++) {
    for (let x = -w; x < w; x++) {
      const pa = at(a, x, y);
      const pb = at(b, x - dx, y - dy);
      if (pa || pb) union++;
      if (pa && pb) inter++;
    }
  }
  return union === 0 ? 0 : 1 - inter / union;
}

/**
 * The SVG with only one group drawn: the root svg element (viewBox kept), any root defs, the
 * ancestors of the group (their own attributes, such as a limb's transform, stay) and the group
 * with everything inside it. Siblings go. A display="none" on the group's own opening tag or on its
 * ancestors is dropped, so a hidden group is shown; hidden descendants (the gaunt and mended look
 * variants of #74 inside a part) stay hidden. Throws on an unknown id.
 */
export function isolateGroup(svg: string, id: string): string {
  type Open = { name: string; start: number; tag: string; id: string | null; defs: boolean };
  const stack: Open[] = [];
  const defs: string[] = [];
  let rootOpen = "";
  let found: { ancestors: Open[]; start: number; openEnd: number; end: number } | null = null;
  const re = /<!--[\s\S]*?-->|<\/?([A-Za-z][\w:-]*)\b[^>]*>/g;
  for (const m of svg.matchAll(re)) {
    const tag = m[0];
    const name = m[1];
    if (!name) continue;
    const start = m.index ?? 0;
    const end = start + tag.length;
    if (tag.startsWith("</")) {
      const top = stack.pop();
      if (!top) continue;
      if (found && !found.end && top.start === found.start) found.end = end;
      if (top.name === "defs" && stack.length === 1) defs.push(svg.slice(top.start, end));
      continue;
    }
    const elId = /\bid\s*=\s*"([^"]*)"/.exec(tag)?.[1] ?? null;
    const selfClosing = tag.endsWith("/>");
    if (!rootOpen && name === "svg") rootOpen = tag;
    if (!found && elId === id && stack.length > 0) {
      found = { ancestors: stack.slice(1), start, openEnd: end, end: selfClosing ? end : 0 };
    }
    if (!selfClosing) stack.push({ name, start, tag, id: elId, defs: name === "defs" });
  }
  if (!found || !found.end) throw new Error(`group not found: ${id}`);
  const show = (t: string): string => t.replace(/\sdisplay\s*=\s*"none"/, "");
  const open = found.ancestors.map((a) => show(a.tag)).join("");
  const close = [...found.ancestors]
    .reverse()
    .map((a) => `</${a.name}>`)
    .join("");
  const own = show(svg.slice(found.start, found.openEnd)) + svg.slice(found.openEnd, found.end);
  return [rootOpen, ...defs, open + own + close, "</svg>"].join("\n");
}

/** SVG text as a base64 data URI. */
export function svgDataUri(svg: string): string {
  return "data:image/svg+xml;base64," + Buffer.from(svg, "utf8").toString("base64");
}

/** Inverse of svgDataUri; also accepts percent-encoded (non-base64) SVG data URIs. */
export function svgFromDataUri(uri: string): string {
  const comma = uri.indexOf(",");
  if (!uri.startsWith("data:") || comma < 0) throw new Error("not a data URI");
  const body = uri.slice(comma + 1);
  return /;base64$/i.test(uri.slice(0, comma))
    ? Buffer.from(body, "base64").toString("utf8")
    : decodeURIComponent(body);
}

// ---------------------------------------------------------------------------------------------
// Character looks (#74). A look variant is <g id="look_<look>_<part>">, a direct child of the
// pre-existing part group <g id="<part>">; worn is visible as authored, gaunt and mended carry
// display="none". The face groups get no variants; the one exception is the mended smile
// (LOOK_SMILE_ID) inside face_neutral. See docs/art-style.md "Character looks (#74)".

/** The three character looks (#74): the game's Look and LOOKS, one source. */
export type ArtLook = Look;
export const ART_LOOKS: readonly ArtLook[] = LOOKS;

/** A tone of the post-#74 character table (CHARACTER_SET in palette.ts). */
export type ToneEntry = { hex: string; looks?: readonly ArtLook[]; family?: boolean };

/** Groups drawn over the head; they never get look variants, so blink and faces work in every look. */
export const FACE_GROUPS: readonly string[] = Object.freeze([
  "eyes_open",
  "eyes_closed",
  "face_neutral",
  "face_happy",
  "face_worried",
]);

export const LOOK_ID = /^look_(gaunt|worn|mended)_(.+)$/u;

/**
 * The one look group that is not a variant of a part (owner answer to the Mira gate, round 2, 1b):
 * mended alone gets a soft smile, <g id="look_mended_smile" display="none">, a direct child of
 * face_neutral. applyLook shows it in mended only; it is drawn over the level mouth and covers it.
 */
export const LOOK_SMILE_ID = "look_mended_smile";
const SMILE_LIKE = /^look_(gaunt|worn|mended)_(smile|mouth)/u;

type SvgNode = {
  name: string;
  tag: string;
  attrs: Record<string, string>;
  children: SvgNode[];
  parent: SvgNode | null;
  start: number;
  end: number;
};

/** A minimal element tree with source offsets (no DOM). Comments are skipped. */
function parseTree(svg: string): SvgNode {
  const root: SvgNode = {
    name: "#root",
    tag: "",
    attrs: {},
    children: [],
    parent: null,
    start: 0,
    end: svg.length,
  };
  const stack: SvgNode[] = [root];
  const re = /<!--[\s\S]*?-->|<\/?([A-Za-z][\w:-]*)\b([^>]*)>/g;
  for (const m of svg.matchAll(re)) {
    const name = m[1];
    if (!name) continue;
    const tag = m[0];
    const start = m.index ?? 0;
    const end = start + tag.length;
    const top = stack[stack.length - 1] as SvgNode;
    if (tag.startsWith("</")) {
      const el = stack.pop();
      if (el) el.end = end;
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of (m[2] ?? "").matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g))
      attrs[a[1] as string] = a[2] as string;
    const el: SvgNode = { name, tag, attrs, children: [], parent: top, start, end };
    top.children.push(el);
    if (!tag.endsWith("/>")) stack.push(el);
  }
  return root;
}

function nodes(el: SvgNode): SvgNode[] {
  const out: SvgNode[] = [el];
  for (const c of el.children) out.push(...nodes(c));
  return out;
}

/**
 * The look rules of #74 (docs/art-style.md "Character looks (#74)") on one character file:
 * variant ids, place, display, no pivot or transform, no nesting, no face variants, the same part
 * set in every look, and the palette: every hex in the family tones of `tones` (or one darker
 * shade), a per-look tone (and its shade) only inside variants of its looks, never #000000.
 */
export function checkLooks(
  svg: string,
  tones: Readonly<Record<string, ToneEntry>>,
): { problems: string[] } {
  const problems: string[] = [];
  const all = nodes(parseTree(svg));
  const variants = all.filter((e) => (e.attrs["id"] ?? "").startsWith("look_"));
  const parts = new Map<ArtLook, string[]>(ART_LOOKS.map((l) => [l, []]));
  const ids = all.flatMap((e) => (e.attrs["id"] ? [e.attrs["id"]] : []));
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i)))
    problems.push(`duplicate id ${id}`);
  for (const v of variants) {
    const id = v.attrs["id"] ?? "";
    const m = LOOK_ID.exec(id);
    if (!m) {
      problems.push(`${id}: not look_<gaunt|worn|mended>_<part>`);
      continue;
    }
    const look = m[1] as ArtLook;
    const part = m[2] as string;
    if (SMILE_LIKE.test(id)) {
      if (id !== LOOK_SMILE_ID) {
        problems.push(`${id}: only mended has a smile, as <g id="${LOOK_SMILE_ID}">`);
        continue;
      }
      if (v.name !== "g") problems.push(`${id}: must be a <g>`);
      if (v.parent?.attrs["id"] !== "face_neutral")
        problems.push(`${id}: must be a direct child of <g id="face_neutral">`);
      if (v.attrs["display"] !== "none") problems.push(`${id}: must carry display="none"`);
      if ("data-pivot" in v.attrs) problems.push(`${id}: has no data-pivot`);
      if ("transform" in v.attrs) problems.push(`${id}: has no transform`);
      for (const inner of nodes(v).slice(1))
        if ((inner.attrs["id"] ?? "").startsWith("look_"))
          problems.push(`${id}: contains another look group ${inner.attrs["id"]}`);
      continue;
    }
    parts.get(look)?.push(part);
    if (v.name !== "g") problems.push(`${id}: a look variant must be a <g>`);
    if (v.parent?.attrs["id"] !== part)
      problems.push(`${id}: must be a direct child of <g id="${part}">`);
    if (FACE_GROUPS.includes(part)) problems.push(`${id}: the face group ${part} gets no variants`);
    if ("data-pivot" in v.attrs) problems.push(`${id}: a variant has no data-pivot`);
    if ("transform" in v.attrs) problems.push(`${id}: a variant has no transform`);
    const hidden = v.attrs["display"] === "none";
    if (look === "worn" && "display" in v.attrs)
      problems.push(`${id}: the worn variant is visible as authored (no display)`);
    if (look !== "worn" && !hidden) problems.push(`${id}: must carry display="none"`);
    for (const inner of nodes(v).slice(1))
      if ((inner.attrs["id"] ?? "").startsWith("look_"))
        problems.push(`${id}: contains another look group ${inner.attrs["id"]}`);
  }
  const set = (l: ArtLook): string => [...(parts.get(l) ?? [])].sort().join(",");
  if (set("gaunt") !== set("worn") || set("mended") !== set("worn"))
    problems.push(
      `the looks cover different parts: gaunt [${set("gaunt")}] worn [${set("worn")}] mended [${set("mended")}]`,
    );

  // Palette: which hex may appear where.
  const allowed = new Set<string>();
  const lookOnly = new Map<string, { name: string; looks: readonly ArtLook[] }>();
  for (const [name, t] of Object.entries(tones)) {
    if (t.family === false) continue;
    for (const hex of [t.hex.toUpperCase(), darkerShade(t.hex)]) {
      allowed.add(hex);
      if (t.looks) lookOnly.set(hex, { name, looks: t.looks });
    }
  }
  const spans = variants.flatMap((v) => {
    const m = LOOK_ID.exec(v.attrs["id"] ?? "");
    return m
      ? [{ look: m[1] as ArtLook, id: v.attrs["id"] ?? "", start: v.start, end: v.end }]
      : [];
  });
  const seen = new Set<string>();
  for (const m of blankComments(svg).matchAll(
    /#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g,
  )) {
    let h = m[1] ?? "";
    if (h.length === 3) h = [...h].map((ch) => ch + ch).join("");
    const hex = "#" + h.toUpperCase();
    const at = m.index ?? 0;
    const inside = spans.find((s) => s.start <= at && at < s.end);
    let why = "";
    if (hex === "#000000") why = "pure black is never used";
    else if (!allowed.has(hex)) why = "not a family tone of the character table or its shade";
    else {
      const only = lookOnly.get(hex);
      if (only && !inside)
        why = `${only.name} is a per-look tone, only inside look_{${only.looks.join(",")}}_*`;
      else if (only && inside && !only.looks.includes(inside.look))
        why = `${only.name} is not allowed in the ${inside.look} look (${inside.id})`;
    }
    const key = `${hex} ${why} ${inside?.id ?? ""}`;
    if (why && !seen.has(key)) {
      seen.add(key);
      problems.push(`${hex}${inside ? " in " + inside.id : ""}: ${why}`);
    }
  }
  return { problems };
}

/**
 * The file with one look shown: display="none" is set on the variants of the other two looks and
 * removed from the chosen look's variants. No other element changes; applying it twice gives the
 * same text.
 */
export function applyLook(svg: string, look: ArtLook): string {
  const ids = [...svg.matchAll(/<g\b[^>]*\bid\s*=\s*"([^"]*)"/gu)].map((m) => m[1] as string);
  const hidden = new Set(lookGroupVisibility(ids, look).hide);
  return svg.replace(/<g\b[^>]*>/g, (tag) => {
    const m = /\bid\s*=\s*"([^"]*)"/u.exec(tag);
    if (!m || !/^look_(gaunt|worn|mended)_/u.test(m[1] as string)) return tag;
    const bare = tag.replace(/\s+display\s*=\s*"none"/u, "");
    if (!hidden.has(m[1] as string)) return bare;
    return bare.replace(m[0], `${m[0]} display="none"`);
  });
}

/**
 * Share of differing pixels between two RGBA images of the same size (#74 AC 4): the count is
 * over the union of the non-transparent pixels of both; a pixel differs when any colour channel
 * differs by more than `tol.channel` or alpha by more than `tol.alpha`. Two empty images give 0.
 */
export function pixelDifference(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  tol: { channel: number; alpha: number } = { channel: 8, alpha: 64 },
): number {
  if (a.length !== b.length) throw new Error("images differ in size");
  let union = 0;
  let differ = 0;
  for (let i = 0; i + 3 < a.length; i += 4) {
    const aa = a[i + 3] as number;
    const ba = b[i + 3] as number;
    if (aa === 0 && ba === 0) continue;
    union++;
    let d = Math.abs(aa - ba) > tol.alpha;
    for (let c = 0; c < 3 && !d; c++)
      d = Math.abs((a[i + c] as number) - (b[i + c] as number)) > tol.channel;
    if (d) differ++;
  }
  return union === 0 ? 0 : differ / union;
}

// ---- #66: geometry helpers (pure, no canvas): transforms, path flattening, group boxes, overlaps,
// stroke coverage and leaf signatures. The binding measure for the intro-still checks (AC 6, 7, 9,
// 11 to 13 of #66; tools/art/intro-rules.ts).

/** An affine matrix [a, b, c, d, e, f] as in SVG: x' = a x + c y + e, y' = b x + d y + f. */
export type Matrix = [number, number, number, number, number, number];
/** An axis-aligned box in board units. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

/** m1 then m2 in SVG order: the result of applying m2 first, then m1 (m1 x m2). */
export function multiply(m1: Matrix, m2: Matrix): Matrix {
  const [a, b, c, d, e, f] = m1;
  const [A, B, C, D, E, F] = m2;
  return [
    a * A + c * B,
    b * A + d * B,
    a * C + c * D,
    b * C + d * D,
    a * E + c * F + e,
    b * E + d * F + f,
  ];
}

export function applyMatrix(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

const numbersIn = (s: string): number[] =>
  (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []).map(Number);

/** Parses an SVG transform list (translate, rotate with or without a centre, scale, skewX, skewY, matrix). */
export function parseTransform(attr: string | undefined): Matrix {
  let m: Matrix = [...IDENTITY];
  if (!attr) return m;
  for (const t of attr.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const fn = t[1] ?? "";
    const n = numbersIn(t[2] ?? "");
    let step: Matrix;
    if (fn === "translate") step = [1, 0, 0, 1, n[0] ?? 0, n[1] ?? 0];
    else if (fn === "scale") step = [n[0] ?? 1, 0, 0, n[1] ?? n[0] ?? 1, 0, 0];
    else if (fn === "matrix")
      step = [n[0] ?? 1, n[1] ?? 0, n[2] ?? 0, n[3] ?? 1, n[4] ?? 0, n[5] ?? 0];
    else if (fn === "rotate") {
      const r = ((n[0] ?? 0) * Math.PI) / 180;
      const [cx, cy] = [n[1] ?? 0, n[2] ?? 0];
      const cos = Math.cos(r);
      const sin = Math.sin(r);
      step = [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy];
    } else if (fn === "skewX") step = [1, 0, Math.tan(((n[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    else if (fn === "skewY") step = [1, Math.tan(((n[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    else throw new Error(`unknown transform function: ${fn}`);
    m = multiply(m, step);
  }
  return m;
}

type Pt = [number, number];

function cubicPoints(p0: Pt, p1: Pt, p2: Pt, p3: Pt, tol: number): Pt[] {
  const len =
    Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) +
    Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) +
    Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const n = Math.min(256, Math.max(8, 2 * Math.ceil(Math.sqrt(len / Math.max(tol, 1e-3)))));
  const out: Pt[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  out.push([p3[0], p3[1]]);
  return out;
}

function arcPoints(
  p0: Pt,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  large: boolean,
  sweep: boolean,
  p1: Pt,
  tol: number,
): Pt[] {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx === 0 || ry === 0 || (p0[0] === p1[0] && p0[1] === p1[1])) return [[p1[0], p1[1]]];
  const phi = (phiDeg * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (p0[0] - p1[0]) / 2;
  const dy = (p0[1] - p1[1]) / 2;
  const x1 = cos * dx + sin * dy;
  const y1 = -sin * dx + cos * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  let k = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) k = -k;
  const cxp = (k * rx * y1) / ry;
  const cyp = (-k * ry * x1) / rx;
  const cx = cos * cxp - sin * cyp + (p0[0] + p1[0]) / 2;
  const cy = sin * cxp + cos * cyp + (p0[1] + p1[1]) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number): number => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const t1 = ang(1, 0, (x1 - cxp) / rx, (y1 - cyp) / ry);
  let dt = ang((x1 - cxp) / rx, (y1 - cyp) / ry, (-x1 - cxp) / rx, (-y1 - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const r = Math.max(rx, ry);
  const step = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - Math.max(tol, 1e-3) / r)));
  const n = Math.min(512, Math.max(8, Math.ceil(Math.abs(dt) / Math.max(step, 1e-3))));
  const out: Pt[] = [];
  for (let i = 1; i < n; i++) {
    const t = t1 + (dt * i) / n;
    const ex = rx * Math.cos(t);
    const ey = ry * Math.sin(t);
    out.push([cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]);
  }
  out.push([p1[0], p1[1]]);
  return out;
}

/**
 * Flattens path data into polylines, one per subpath (M L H V C S Q T A Z, absolute and
 * relative). Curves are split so the chord error stays near `tolerance` (board units); Z adds the
 * start point again.
 */
export function flattenPath(d: string, tolerance = 0.5): [number, number][][] {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const subs: Pt[][] = [];
  let cur: Pt[] = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cmd = "";
  let lastCtrl: Pt | null = null;
  let lastQ: Pt | null = null;
  let i = 0;
  const num = (): number => Number(tokens[i++]);
  const isNum = (): boolean => i < tokens.length && !/^[A-Za-z]$/.test(tokens[i] ?? "");
  const flag = (): boolean => {
    // flags may be glued to the next number ("01" or "1 0"); take one digit
    const t = tokens[i] ?? "0";
    if (t.length > 1 && /^[01]/.test(t)) {
      tokens[i] = t.slice(1);
      return t[0] === "1";
    }
    i++;
    return Number(t) !== 0;
  };
  const start = (): void => {
    if (cur.length > 1) subs.push(cur);
    cur = [[x, y]];
  };
  while (i < tokens.length) {
    const t = tokens[i] ?? "";
    if (/^[A-Za-z]$/.test(t)) {
      cmd = t;
      i++;
    } else if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === "Z") {
      if (cur.length) cur.push([sx, sy]);
      x = sx;
      y = sy;
      if (cur.length > 1) subs.push(cur);
      cur = [];
      lastCtrl = lastQ = null;
      continue;
    }
    if (!isNum()) continue;
    do {
      if (C === "M") {
        x = num() + (rel ? x : 0);
        y = num() + (rel ? y : 0);
        sx = x;
        sy = y;
        start();
        cmd = rel ? "l" : "L";
        lastCtrl = lastQ = null;
        break;
      }
      if (!cur.length) cur = [[x, y]];
      if (C === "L") {
        x = num() + (rel ? x : 0);
        y = num() + (rel ? y : 0);
        cur.push([x, y]);
        lastCtrl = lastQ = null;
      } else if (C === "H") {
        x = num() + (rel ? x : 0);
        cur.push([x, y]);
        lastCtrl = lastQ = null;
      } else if (C === "V") {
        y = num() + (rel ? y : 0);
        cur.push([x, y]);
        lastCtrl = lastQ = null;
      } else if (C === "C" || C === "S") {
        const p0: Pt = [x, y];
        let p1: Pt;
        if (C === "C") p1 = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        else p1 = lastCtrl ? [2 * x - lastCtrl[0], 2 * y - lastCtrl[1]] : [x, y];
        const p2: Pt = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        const p3: Pt = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        cur.push(...cubicPoints(p0, p1, p2, p3, tolerance));
        [x, y] = p3;
        lastCtrl = p2;
        lastQ = null;
      } else if (C === "Q" || C === "T") {
        const p0: Pt = [x, y];
        let q: Pt;
        if (C === "Q") q = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        else q = lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y];
        const p3: Pt = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        const p1: Pt = [p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1])];
        const p2: Pt = [p3[0] + (2 / 3) * (q[0] - p3[0]), p3[1] + (2 / 3) * (q[1] - p3[1])];
        cur.push(...cubicPoints(p0, p1, p2, p3, tolerance));
        [x, y] = p3;
        lastQ = q;
        lastCtrl = null;
      } else if (C === "A") {
        const rx = num();
        const ry = num();
        const rot = num();
        const large = flag();
        const sweep = flag();
        const p1: Pt = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
        cur.push(...arcPoints([x, y], rx, ry, rot, large, sweep, p1, tolerance));
        [x, y] = p1;
        lastCtrl = lastQ = null;
      } else {
        i++;
      }
    } while (isNum());
  }
  if (cur.length > 1) subs.push(cur);
  return subs;
}

/** A parsed element: name, attributes, children and its offsets in the source text. */
export type ArtNode = {
  name: string;
  attrs: Record<string, string>;
  children: ArtNode[];
  parent: ArtNode | null;
  start: number;
  openEnd: number;
  closeStart: number;
  end: number;
};

/** A small SVG tree parser (no DOM): elements with attributes and source offsets. Returns a #root node. */
export function parseSvgTree(svg: string): ArtNode {
  const root: ArtNode = {
    name: "#root",
    attrs: {},
    children: [],
    parent: null,
    start: 0,
    openEnd: 0,
    closeStart: svg.length,
    end: svg.length,
  };
  const stack: ArtNode[] = [root];
  for (const m of svg.matchAll(/<!--[\s\S]*?-->|<\/?([A-Za-z][\w:-]*)\b([^>]*)>/g)) {
    const name = m[1];
    if (!name) continue;
    const tag = m[0];
    const start = m.index ?? 0;
    const end = start + tag.length;
    const top = stack[stack.length - 1] as ArtNode;
    if (tag.startsWith("</")) {
      const el = stack.length > 1 ? (stack.pop() as ArtNode) : top;
      el.closeStart = start;
      el.end = end;
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const a of (m[2] ?? "").matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g))
      attrs[a[1] as string] = a[2] as string;
    const el: ArtNode = {
      name,
      attrs,
      children: [],
      parent: top,
      start,
      openEnd: end,
      closeStart: end,
      end,
    };
    top.children.push(el);
    if (!tag.endsWith("/>")) stack.push(el);
  }
  return root;
}

export function svgNodes(el: ArtNode): ArtNode[] {
  const out: ArtNode[] = [el];
  for (const c of el.children) out.push(...svgNodes(c));
  return out;
}

export function findById(root: ArtNode, id: string): ArtNode | undefined {
  return svgNodes(root).find((e) => e.attrs["id"] === id);
}

const SHAPE_NAMES = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"]);

/** A presentation property from the attribute or the style attribute (style wins). */
function prop(el: ArtNode, name: string): string | undefined {
  const st = el.attrs["style"];
  if (st) {
    const m = new RegExp("(?:^|;)\\s*" + name + "\\s*:\\s*([^;]+)").exec(st);
    if (m?.[1]) return m[1].trim();
  }
  return el.attrs[name];
}
/** The inherited value of a presentation property (the element, then its ancestors). */
function inherited(el: ArtNode, name: string): string | undefined {
  for (let e: ArtNode | null = el; e; e = e.parent) {
    const v = prop(e, name);
    if (v !== undefined && v !== "inherit") return v;
  }
  return undefined;
}
const hiddenNode = (el: ArtNode): boolean => prop(el, "display") === "none";

/** The transform from the element's own user space to the board (all ancestors and its own transform). */
export function nodeMatrix(el: ArtNode): Matrix {
  const chain: ArtNode[] = [];
  for (let e: ArtNode | null = el; e && e.name !== "#root"; e = e.parent) chain.unshift(e);
  return chain.reduce<Matrix>(
    (m, e) => (e.name === "svg" ? m : multiply(m, parseTransform(e.attrs["transform"]))),
    [...IDENTITY],
  );
}

const ellipsePoints = (cx: number, cy: number, rx: number, ry: number): Pt[] => {
  const out: Pt[] = [];
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI;
    out.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return out;
};

/** The outline of one shape element in its own user space, as polylines (closed shapes end at the start). */
export function shapePolylines(el: ArtNode, tolerance = 0.5): Pt[][] {
  const a = el.attrs;
  const n = (k: string, d = 0): number => (a[k] === undefined ? d : Number(a[k]));
  switch (el.name) {
    case "path":
      return flattenPath(a["d"] ?? "", tolerance);
    case "rect": {
      const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
      return [
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
          [x, y],
        ],
      ];
    }
    case "circle":
      return [ellipsePoints(n("cx"), n("cy"), n("r"), n("r"))];
    case "ellipse":
      return [ellipsePoints(n("cx"), n("cy"), n("rx"), n("ry"))];
    case "line":
      return [
        [
          [n("x1"), n("y1")],
          [n("x2"), n("y2")],
        ],
      ];
    case "polyline":
    case "polygon": {
      const v = numbersIn(a["points"] ?? "");
      const pts: Pt[] = [];
      for (let i = 0; i + 1 < v.length; i += 2) pts.push([v[i] as number, v[i + 1] as number]);
      if (el.name === "polygon" && pts.length) pts.push([...(pts[0] as Pt)]);
      return [pts];
    }
    default:
      return [];
  }
}

/** Half the drawn stroke width of a shape in board units (0 when it has no stroke). */
function halfStroke(el: ArtNode, m: Matrix): number {
  const stroke = inherited(el, "stroke");
  if (!stroke || stroke === "none") return 0;
  const w = Number.parseFloat(inherited(el, "stroke-width") ?? "1");
  const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  return ((Number.isFinite(w) ? w : 1) * scale) / 2;
}

/** The visible shape elements at or under a node (display="none" subtrees skipped). */
function visibleShapes(el: ArtNode): ArtNode[] {
  if (hiddenNode(el) || el.name === "defs") return [];
  if (SHAPE_NAMES.has(el.name)) return [el];
  return el.children.flatMap(visibleShapes);
}

function unionBox(a: Box | null, b: Box): Box {
  return a
    ? {
        x0: Math.min(a.x0, b.x0),
        y0: Math.min(a.y0, b.y0),
        x1: Math.max(a.x1, b.x1),
        y1: Math.max(a.y1, b.y1),
      }
    : b;
}

/** The board box of one shape element: its outline with every transform applied, plus half its stroke width. */
export function shapeBox(el: ArtNode): Box | null {
  const m = nodeMatrix(el);
  let box: Box | null = null;
  for (const line of shapePolylines(el))
    for (const [x, y] of line) {
      const [X, Y] = applyMatrix(m, x, y);
      box = unionBox(box, { x0: X, y0: Y, x1: X, y1: Y });
    }
  if (!box) return null;
  const h = halfStroke(el, m);
  return { x0: box.x0 - h, y0: box.y0 - h, x1: box.x1 + h, y1: box.y1 + h };
}

/**
 * The board box of an element (a group or a shape) by id: every visible descendant shape, all
 * transforms from the root down, plus half the stroke width. Null for a missing id or nothing drawn.
 */
export function groupBox(svg: string, id: string): Box | null {
  const el = findById(parseSvgTree(svg), id);
  if (!el) return null;
  let box: Box | null = null;
  for (const s of visibleShapes(el)) {
    const b = shapeBox(s);
    if (b) box = unionBox(box, b);
  }
  return box;
}

const boxArea = (b: Box): number => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);

/** The share of a's area that lies inside b (0 to 1; 0 for an empty a). */
export function overlapShare(a: Box, b: Box): number {
  const A = boxArea(a);
  if (A <= 0) return 0;
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (w <= 0 || h <= 0) return 0;
  return Math.min(1, (w * h) / A);
}

const segDist = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/**
 * The share of a box's grid cells (cell size in board units) whose centre lies within half the
 * stroke width of a stroked outline of the group: the drawn strokes, not their bounding box. Fills
 * do not count.
 */
export function strokeCoverage(svg: string, id: string, box: Box, cell = 2): number {
  const el = findById(parseSvgTree(svg), id);
  if (!el) return 0;
  type Seg = [number, number, number, number, number];
  const segs: Seg[] = [];
  for (const s of visibleShapes(el)) {
    const m = nodeMatrix(s);
    const h = halfStroke(s, m);
    if (h <= 0) continue;
    for (const line of shapePolylines(s, 0.25)) {
      const pts = line.map(([x, y]) => applyMatrix(m, x, y));
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1] as Pt, pts[i] as Pt];
        if (Math.max(a[0], b[0]) + h < box.x0 || Math.min(a[0], b[0]) - h > box.x1) continue;
        if (Math.max(a[1], b[1]) + h < box.y0 || Math.min(a[1], b[1]) - h > box.y1) continue;
        segs.push([a[0], a[1], b[0], b[1], h]);
      }
    }
  }
  const nx = Math.max(1, Math.round((box.x1 - box.x0) / cell));
  const ny = Math.max(1, Math.round((box.y1 - box.y0) / cell));
  const cw = (box.x1 - box.x0) / nx;
  const ch = (box.y1 - box.y0) / ny;
  let hit = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const px = box.x0 + (i + 0.5) * cw;
      const py = box.y0 + (j + 0.5) * ch;
      if (segs.some(([ax, ay, bx, by, h]) => segDist(px, py, ax, ay, bx, by) <= h)) hit++;
    }
  return hit / (nx * ny);
}

/** A raster of drawn cells on a grid aligned to multiples of `cell` (cell centres at (i + 0.5) * cell). */
type Grid = { i0: number; j0: number; nx: number; ny: number; cell: number };

/** The fill of a shape is painted unless fill is "none" (or a zero opacity); SVG's default fill is black. */
function paintsFill(el: ArtNode): boolean {
  const f = inherited(el, "fill");
  if (f === "none" || f === "transparent") return false;
  const op = Number.parseFloat(inherited(el, "fill-opacity") ?? "1");
  return !(Number.isFinite(op) && op <= 0);
}
function paintsNothing(el: ArtNode): boolean {
  for (let e: ArtNode | null = el; e; e = e.parent) {
    const op = prop(e, "opacity");
    if (op !== undefined && Number.parseFloat(op) <= 0) return true;
    if (prop(e, "visibility") === "hidden" && e === el) return true;
  }
  return false;
}

/** Marks the grid cells whose centre lies in a shape's painted fill or stroke. */
function rasterShape(el: ArtNode, g: Grid, out: Uint8Array): void {
  if (paintsNothing(el)) return;
  const m = nodeMatrix(el);
  const lines = shapePolylines(el, 0.25).map((l) => l.map(([x, y]) => applyMatrix(m, x, y)));
  const { i0, j0, nx, ny, cell } = g;
  if (paintsFill(el) && el.name !== "line" && el.name !== "polyline") {
    const evenOdd = inherited(el, "fill-rule") === "evenodd";
    type Edge = [number, number, number, number, number];
    const edges: Edge[] = [];
    for (const l of lines) {
      if (l.length < 3) continue;
      for (let k = 0; k < l.length; k++) {
        const a = l[k] as Pt;
        const b = l[(k + 1) % l.length] as Pt;
        if (a[1] === b[1]) continue;
        edges.push(a[1] < b[1] ? [a[0], a[1], b[0], b[1], 1] : [b[0], b[1], a[0], a[1], -1]);
      }
    }
    if (edges.length) {
      let ylo = Infinity;
      let yhi = -Infinity;
      for (const e of edges) {
        ylo = Math.min(ylo, e[1]);
        yhi = Math.max(yhi, e[3]);
      }
      const ja = Math.max(0, Math.ceil(ylo / cell - 0.5) - j0);
      const jb = Math.min(ny - 1, Math.floor(yhi / cell - 0.5) - j0);
      for (let j = ja; j <= jb; j++) {
        const y = (j0 + j + 0.5) * cell;
        const xs: [number, number][] = [];
        for (const [ax, ay, bx, by, w] of edges)
          if (y >= ay && y < by) xs.push([ax + ((y - ay) / (by - ay)) * (bx - ax), w]);
        xs.sort((p, q) => p[0] - q[0]);
        let wind = 0;
        for (let k = 0; k + 1 < xs.length; k++) {
          wind = evenOdd ? wind ^ 1 : wind + (xs[k] as [number, number])[1];
          if (wind === 0) continue;
          const xa = (xs[k] as [number, number])[0];
          const xb = (xs[k + 1] as [number, number])[0];
          const ia = Math.max(0, Math.ceil(xa / cell - 0.5) - i0);
          const ib = Math.min(nx - 1, Math.ceil(xb / cell - 0.5) - 1 - i0);
          for (let i = ia; i <= ib; i++) out[j * nx + i] = 1;
        }
      }
    }
  }
  const h = halfStroke(el, m);
  if (h <= 0) return;
  const op = Number.parseFloat(inherited(el, "stroke-opacity") ?? "1");
  if (Number.isFinite(op) && op <= 0) return;
  for (const l of lines)
    for (let k = 1; k < l.length; k++) {
      const [ax, ay] = l[k - 1] as Pt;
      const [bx, by] = l[k] as Pt;
      const ia = Math.max(0, Math.ceil((Math.min(ax, bx) - h) / cell - 0.5) - i0);
      const ib = Math.min(nx - 1, Math.floor((Math.max(ax, bx) + h) / cell - 0.5) - i0);
      const ja = Math.max(0, Math.ceil((Math.min(ay, by) - h) / cell - 0.5) - j0);
      const jb = Math.min(ny - 1, Math.floor((Math.max(ay, by) + h) / cell - 0.5) - j0);
      for (let j = ja; j <= jb; j++)
        for (let i = ia; i <= ib; i++) {
          if (out[j * nx + i]) continue;
          const px = (i0 + i + 0.5) * cell;
          const py = (j0 + j + 0.5) * cell;
          if (segDist(px, py, ax, ay, bx, by) < h) out[j * nx + i] = 1;
        }
    }
}

/** The drawn cells of the visible shapes under an element on a grid (shapes whose box misses the grid are skipped). */
function rasterElement(el: ArtNode, g: Grid): Uint8Array {
  const out = new Uint8Array(g.nx * g.ny);
  const gx0 = g.i0 * g.cell;
  const gy0 = g.j0 * g.cell;
  const gx1 = (g.i0 + g.nx) * g.cell;
  const gy1 = (g.j0 + g.ny) * g.cell;
  for (const s of visibleShapes(el)) {
    const b = shapeBox(s);
    if (!b || b.x1 < gx0 || b.x0 > gx1 || b.y1 < gy0 || b.y0 > gy1) continue;
    rasterShape(s, g, out);
  }
  return out;
}
const gridOf = (b: Box, cell: number): Grid => {
  const i0 = Math.floor(b.x0 / cell);
  const j0 = Math.floor(b.y0 / cell);
  return {
    i0,
    j0,
    nx: Math.max(1, Math.ceil(b.x1 / cell) - i0),
    ny: Math.max(1, Math.ceil(b.y1 / cell) - j0),
    cell,
  };
};

/**
 * The drawn cells of group `id` of `svg` on the `cell`-unit grid that covers `box` (row-major, 1 =
 * drawn): the same raster as drawnOverlapShare, for placing figures and for reports. Null for a missing id.
 */
export function drawnMask(
  svg: string,
  id: string,
  box: Box,
  cell = 2,
): { x0: number; y0: number; nx: number; ny: number; cell: number; data: Uint8Array } | null {
  const el = findById(parseSvgTree(svg), id);
  if (!el) return null;
  const g = gridOf(box, cell);
  return { x0: g.i0 * cell, y0: g.j0 * cell, nx: g.nx, ny: g.ny, cell, data: rasterElement(el, g) };
}

/**
 * The share (0 to 1) of group `idA` of `svgA` whose drawn area (the fills and strokes of its visible
 * shapes, every transform applied, sampled at the centres of `cell`-unit grid cells) lies on the drawn
 * area of group `idB` of `svgB` (the two files may differ). 0 when a group is missing or draws
 * nothing. Only the part of A's box that meets B's box is rasterised for B (bounding-box cull).
 */
export function drawnOverlapShare(
  svgA: string,
  idA: string,
  svgB: string,
  idB: string,
  cell = 2,
): number {
  const a = findById(parseSvgTree(svgA), idA);
  const b = findById(parseSvgTree(svgB), idB);
  if (!a || !b) return 0;
  const boxOf = (el: ArtNode): Box | null => {
    let box: Box | null = null;
    for (const s of visibleShapes(el)) {
      const sb = shapeBox(s);
      if (sb) box = unionBox(box, sb);
    }
    return box;
  };
  const ba = boxOf(a);
  const bb = boxOf(b);
  if (!ba || !bb) return 0;
  const ga = gridOf(ba, cell);
  const ra = rasterElement(a, ga);
  let drawn = 0;
  for (const v of ra) drawn += v;
  if (drawn === 0) return 0;
  const ix0 = Math.max(ba.x0, bb.x0);
  const iy0 = Math.max(ba.y0, bb.y0);
  const ix1 = Math.min(ba.x1, bb.x1);
  const iy1 = Math.min(ba.y1, bb.y1);
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  const gb = gridOf({ x0: ix0, y0: iy0, x1: ix1, y1: iy1 }, cell);
  const rb = rasterElement(b, gb);
  let both = 0;
  for (let j = 0; j < gb.ny; j++)
    for (let i = 0; i < gb.nx; i++) {
      if (!rb[j * gb.nx + i]) continue;
      const ai = gb.i0 + i - ga.i0;
      const aj = gb.j0 + j - ga.j0;
      if (ai < 0 || aj < 0 || ai >= ga.nx || aj >= ga.ny) continue;
      both += ra[aj * ga.nx + ai] as number;
    }
  return both / drawn;
}

/**
 * The source text of each leaf element under an element (wrapper groups and their transforms
 * ignored), with its id attribute removed and runs of whitespace collapsed: equal signatures mean
 * the same drawing. Empty for a missing id.
 */
export function leafSignatures(svg: string, id: string): string[] {
  const el = findById(parseSvgTree(svg), id);
  if (!el) return [];
  const out: string[] = [];
  const go = (e: ArtNode): void => {
    if (e.name !== "g" && e.children.length === 0) {
      out.push(leafSignature(svg.slice(e.start, e.end)));
      return;
    }
    e.children.forEach(go);
  };
  el.children.forEach(go);
  return out;
}

/** One leaf's signature: id removed, whitespace collapsed. */
export function leafSignature(markup: string): string {
  return markup
    .replace(/\s+id\s*=\s*"[^"]*"/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s+(\/?>)$/, "$1")
    .trim();
}
