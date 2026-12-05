// Shared rendering helpers for the art tools (own headless Edge through ArtBrowser).
// The page must be loaded first (browser.load of any HTML).
import type { ArtBrowser } from "./browser";
import { svgDataUri } from "./lib";

/** A rectangle in viewBox units. */
export type Box = { x: number; y: number; w: number; h: number };

/** The root viewBox of an SVG text. */
export function viewBoxOf(svg: string): Box {
  const m = /<svg\b[^>]*\bviewBox\s*=\s*"([^"]*)"/.exec(svg);
  const n = (m?.[1] ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v))) throw new Error("no viewBox");
  return { x: n[0] as number, y: n[1] as number, w: n[2] as number, h: n[3] as number };
}

/** The SVG with its root viewBox replaced (no width or height, so it scales to the img box). */
export function withViewBox(svg: string, b: Box): string {
  return svg.replace(/(<svg\b[^>]*\bviewBox\s*=\s*")[^"]*(")/, `$1${b.x} ${b.y} ${b.w} ${b.h}$2`);
}

export function unionBox(boxes: Box[], margin = 0): Box {
  const x0 = Math.min(...boxes.map((b) => b.x)) - margin;
  const y0 = Math.min(...boxes.map((b) => b.y)) - margin;
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)) + margin;
  const y1 = Math.max(...boxes.map((b) => b.y + b.h)) + margin;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Bounding box (viewBox units) of the pixels whose alpha is above `minAlpha`, the whole viewBox
 * drawn at `pxPerUnit`. Null for an empty picture.
 */
export async function figureBox(
  browser: ArtBrowser,
  svg: string,
  pxPerUnit = 1,
  minAlpha = 0,
): Promise<Box | null> {
  const vb = viewBoxOf(svg);
  const w = Math.round(vb.w * pxPerUnit);
  const h = Math.round(vb.h * pxPerUnit);
  const r = await browser.evaluate<{
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(svgDataUri(svg))}; await img.decode();
    const c = document.createElement("canvas"); c.width = ${w}; c.height = ${h};
    const g = c.getContext("2d"); g.drawImage(img, 0, 0, ${w}, ${h});
    const d = g.getImageData(0, 0, ${w}, ${h}).data;
    let x0 = ${w}, y0 = ${h}, x1 = -1, y1 = -1;
    for (let y = 0; y < ${h}; y++) for (let x = 0; x < ${w}; x++) {
      if (d[(y * ${w} + x) * 4 + 3] > ${minAlpha}) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  })()`);
  if (!r) return null;
  return {
    x: vb.x + r.x0 / pxPerUnit,
    y: vb.y + r.y0 / pxPerUnit,
    w: (r.x1 - r.x0 + 1) / pxPerUnit,
    h: (r.y1 - r.y0 + 1) / pxPerUnit,
  };
}

/** RGBA pixels of the SVG cropped to `box`, drawn `height` px high on a transparent canvas. */
export async function rasterBox(
  browser: ArtBrowser,
  svg: string,
  box: Box,
  height: number,
): Promise<{ w: number; h: number; data: Uint8ClampedArray }> {
  const w = Math.round((box.w / box.h) * height);
  const b64 = await browser.evaluate<string>(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(svgDataUri(withViewBox(svg, box)))}; await img.decode();
    const c = document.createElement("canvas"); c.width = ${w}; c.height = ${height};
    const g = c.getContext("2d"); g.drawImage(img, 0, 0, ${w}, ${height});
    const d = g.getImageData(0, 0, ${w}, ${height}).data;
    let s = ""; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
    return btoa(s);
  })()`);
  return { w, h: height, data: new Uint8ClampedArray(Buffer.from(b64, "base64")) };
}
