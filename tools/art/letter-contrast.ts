// The letter contrast gate of the see-through story box (#150 AC 6). The definition (also in
// docs/art-style.md; #132, addendum 2, WCAG 2.2 G18):
// - letter: glyph coverage of 40 % or more, measured as grey-scale white on black; rim pixels of
//   2 to 40 % are anti-aliasing and count neither as letter nor as background;
// - background: every pixel the letter does not touch, up to 1.5 css px from the letter outline;
// - value: linear light averaged over a 1 css px circle, against the letter colour;
// - the lowest value over all letters counts; the lowest single device pixel is information.
// Pure (pixel arrays in, numbers out): glass-page.ts runs it in the browser, the tests in Node.

/** pass: the gate (a value under it fails); limit: what no picture may ever go under. */
export const GLASS_GATE = { pass: 5.5, limit: 4.5 } as const;

/** The gate is compared unrounded: 5.49 fails. */
export const passesGate = (lowest: number): boolean => lowest >= GLASS_GATE.pass;

export interface Pixels {
  w: number;
  h: number;
  /** RGBA, 4 values per device pixel. */
  data: Uint8ClampedArray;
}

export interface LetterInput {
  /** The line white on black, nothing else. */
  mask: Pixels;
  /** The picture with the letter edge and transparent letters. */
  shot: Pixels;
  dpr: number;
  /** The letter colour, [r, g, b]. */
  letter: readonly [number, number, number];
  /** The boxes of the text lines, css px of the pictures. */
  rects: readonly { x: number; y: number; w: number; h: number }[];
}

export interface LetterResult {
  lowest: number;
  single: number;
  /** The number of background pixels measured. */
  pixels: number;
}

const linear = (c: number): number => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

const luminance = (r: number, g: number, b: number): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

export function letterContrast(a: LetterInput): LetterResult {
  const { w: W, h: H } = a.mask;
  const { dpr } = a;
  const M = a.mask.data;
  const S = a.shot.data;
  const K = luminance(...a.letter) + 0.05;
  const cov = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++)
    cov[i] = Math.max(M[i * 4] ?? 0, M[i * 4 + 1] ?? 0, M[i * 4 + 2] ?? 0) / 255;
  const area = new Uint8Array(W * H);
  const from = (v: number): number => Math.max(0, Math.floor((v - 4) * dpr));
  const to = (v: number, max: number): number => Math.min(max, (v + 4) * dpr);
  for (const r of a.rects)
    for (let y = from(r.y); y < to(r.y + r.h, H); y++)
      for (let x = from(r.x); x < to(r.x + r.w, W); x++) area[y * W + x] = 1;
  const m = Math.ceil(3.5 * dpr);
  const off: [number, number, number][] = [];
  for (let dy = -m; dy <= m; dy++)
    for (let dx = -m; dx <= m; dx++) off.push([dx, dy, Math.hypot(dx, dy)]);
  off.sort((p, q) => p[2] - q[2]);
  // Background: not touched by a letter, and within 1.5 css px of its outline (the centre of a
  // pixel to the edge of a letter pixel).
  const bg = new Uint8Array(W * H);
  let pixels = 0;
  for (let y = m; y < H - m; y++)
    for (let x = m; x < W - m; x++) {
      const i = y * W + x;
      if (!area[i] || (cov[i] as number) > 0.02) continue;
      for (const [dx, dy, d] of off) {
        if ((d - 0.5) / dpr > 1.5) break;
        if ((cov[(y + dy) * W + x + dx] as number) >= 0.4) {
          bg[i] = 1;
          pixels++;
          break;
        }
      }
    }
  const lum = (i: number): number => luminance(S[i * 4] ?? 0, S[i * 4 + 1] ?? 0, S[i * 4 + 2] ?? 0);
  const rad = 0.5 * dpr;
  const mm = Math.floor(rad);
  const circle: number[] = [];
  for (let dy = -mm; dy <= mm; dy++)
    for (let dx = -mm; dx <= mm; dx++)
      if (Math.hypot(dx, dy) <= rad + 1e-6) circle.push(dy * W + dx);
  let lowest = Infinity;
  let single = Infinity;
  for (let i = 0; i < W * H; i++) {
    if (!bg[i]) continue;
    single = Math.min(single, K / (lum(i) + 0.05));
    let sum = 0;
    let n = 0;
    for (const o of circle)
      if (bg[i + o]) {
        sum += lum(i + o);
        n++;
      }
    lowest = Math.min(lowest, K / (sum / n + 0.05));
  }
  return { lowest, single, pixels };
}

type Rgb = readonly [number, number, number];

const ratio = (a: Rgb, b: Rgb): number => {
  const [x, y] = [luminance(...a), luminance(...b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

// The buttons keep their opaque fill: the focus ring (blue, with its own dark edge) and the button
// text (night slate on an ash fill). The gate run passes the computed colours of the page; the
// defaults are those of docs/art-style.md, for the tests.
const RING = [0x4d, 0x9d, 0xe0] as const;
const INK = [0x1d, 0x22, 0x2b] as const;
const BUTTON_FILL = [0xd6, 0xdb, 0xdf] as const;

export const ringEdgeContrast = (ring: Rgb = RING, edge: Rgb = INK): number => ratio(ring, edge);
export const buttonTextContrast = (text: Rgb = INK, fill: Rgb = BUTTON_FILL): number =>
  ratio(text, fill);
