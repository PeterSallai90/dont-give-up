// Pure helpers for the art tools (no I/O, testable in Node). See tools/art/README.md.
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

/** All distinct 6-digit hex colours in a text, upper-case. 3-digit forms are expanded. */
export function extractHexes(svg: string): string[] {
  const found = new Set<string>();
  for (const m of svg.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g)) {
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

/** #65 AC 7 preview fixture for the tint check. Not the game's values: #18 and the owner set those. */
export const PREVIEW_TINTS = { low: "#A8B8D8", bright: "#FFE8C0" } as const;

/** Per-channel multiply of RGBA pixels by a tint colour (the maths of a Pixi tint); alpha is kept. */
export function multiplyTint(rgba: Uint8ClampedArray, tint: string): Uint8ClampedArray {
  const [tr, tg, tb] = hexToRgb(tint);
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    out[i] = Math.round(((rgba[i] as number) * tr) / 255);
    out[i + 1] = Math.round(((rgba[i + 1] as number) * tg) / 255);
    out[i + 2] = Math.round(((rgba[i + 2] as number) * tb) / 255);
    out[i + 3] = rgba[i + 3] as number;
  }
  return out;
}

/** Share of pixels whose WCAG relative luminance is strictly below `maxLuminance` (default 0.10). */
export function darkShare(rgba: Uint8ClampedArray, maxLuminance = 0.1): number {
  const lin = (v: number): number => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  let dark = 0;
  const n = Math.floor(rgba.length / 4);
  for (let i = 0; i < n; i++) {
    const y =
      0.2126 * lin(rgba[i * 4] as number) +
      0.7152 * lin(rgba[i * 4 + 1] as number) +
      0.0722 * lin(rgba[i * 4 + 2] as number);
    if (y < maxLuminance) dark++;
  }
  return n === 0 ? 0 : dark / n;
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
 * with everything inside it. Siblings go. A display="none" on the group or its ancestors is
 * dropped, so a hidden group is shown. Throws on an unknown id.
 */
export function isolateGroup(svg: string, id: string): string {
  type Open = { name: string; start: number; tag: string; id: string | null; defs: boolean };
  const stack: Open[] = [];
  const defs: string[] = [];
  let rootOpen = "";
  let found: { ancestors: Open[]; start: number; end: number } | null = null;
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
      found = { ancestors: stack.slice(1), start, end: selfClosing ? end : 0 };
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
  return [rootOpen, ...defs, open + show(svg.slice(found.start, found.end)) + close, "</svg>"].join(
    "\n",
  );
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
