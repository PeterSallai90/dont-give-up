// Pictures of a round as DOM image layers (#21): one group of a drawing, or a figure in its look.
import { applyLook, dropHiddenLooks, LOOKS, type Look } from "../../game/character-look";
import { cropFigure } from "../../game/figure-text";
import type { MinigameInput } from "../types";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const G_TAG = /<(\/?)g\b[^>]*>/gu;

/** One group of the drawing as its own SVG, cropped to the group's data-box. */
export function svgLayer(svg: string, id: string): { text: string; box: Box } {
  const open = [...svg.matchAll(/<g\b[^>]*>/gu)].find((m) => m[0].includes(` id="${id}"`));
  if (!open) throw new Error("no group " + id);
  const values = /\bdata-box="([^"]*)"/u.exec(open[0])?.[1]?.trim().split(/\s+/u).map(Number);
  const [x, y, w, h] = values ?? [];
  if (x === undefined || y === undefined || w === undefined || h === undefined) {
    throw new Error("no data-box on group " + id);
  }
  let depth = 0;
  G_TAG.lastIndex = open.index;
  for (let m = G_TAG.exec(svg); m; m = G_TAG.exec(svg)) {
    if (m[1]) depth--;
    else if (!m[0].endsWith("/>")) depth++;
    if (depth === 0) {
      const group = svg.slice(open.index, m.index + m[0].length);
      const ns = "http://www.w3.org/2000/svg";
      const text = `<svg xmlns="${ns}" viewBox="${x} ${y} ${w} ${h}">${group}</svg>`;
      return { text, box: { x, y, w, h } };
    }
  }
  throw new Error("group " + id + " is not closed");
}

/** A figure's drawing with one look shown, cropped to its box. */
export function figureLayer(svg: string, look: Look, box: Box): string {
  return cropFigure(dropHiddenLooks(applyLook(svg, look)), box, { w: box.w, h: box.h });
}

/** The end of the last load, so pictures are decoded one at a time. */
let queue: Promise<unknown> = Promise.resolve();

/** Decodes a layer as an image. Each one starts in its own task, also when asked for together. */
export function loadLayer(
  svgText: string,
  box: Box,
  signal: AbortSignal,
): Promise<HTMLImageElement> {
  const load = async (): Promise<HTMLImageElement> => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    signal.throwIfAborted();
    const img = new Image();
    const sized = cropFigure(svgText, box, { w: Math.ceil(box.w), h: Math.ceil(box.h) });
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized);
    await img.decode();
    signal.throwIfAborted();
    return img;
  };
  const result = queue.then(load);
  // The queue keeps the order only, never the picture.
  queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/** The look the story gave with the round; a missing or unknown one is "worn". */
export function lookOf(params: MinigameInput["params"]): Look {
  return LOOKS.find((look) => look === params["look"]) ?? "worn";
}
