import { Texture, type Application } from "pixi.js";
import type { CastId } from "../game/cast-tag";
import { applyLook, dropHiddenLooks } from "../game/character-look";
import { FIGURE_BOXES } from "../game/figure-placement";
import type { FigureSpec } from "../game/figure-plan";
import { coverFit } from "../game/scene-fit";
import { FIGURE_URLS } from "./figure-files";

/** Texture pixels per board unit: the larger cover fit of the two orientations, to a quarter. */
export function figureResolution(
  screenW: number,
  screenH: number,
  dpr: number,
  placeScale: number,
): number {
  const fit = Math.max(coverFit(screenW, screenH).scale, coverFit(screenH, screenW).scale);
  const wanted = Math.ceil(fit * dpr * placeScale * 4) / 4;
  return Math.min(2, Math.max(0.25, wanted));
}

/** The SVG text cropped to the figure box and sized to the pixels asked for. */
export function cropFigure(
  svg: string,
  box: { x: number; y: number; w: number; h: number },
  px: {
    w: number;
    h: number;
  },
): string {
  const view = `${box.x} ${box.y} ${box.w} ${box.h}`;
  const ns = "http://www.w3.org/2000/svg";
  const root = `<svg xmlns="${ns}" viewBox="${view}" width="${px.w}" height="${px.h}">`;
  return svg.replace(/<svg\b[^>]*>/u, () => root);
}

export interface FigureRaster {
  load(spec: FigureSpec): Promise<Texture>;
}

/**
 * Makes one texture per figure (#107, ADR 0009 point 6): the file text is kept, the look is applied
 * and the hidden looks dropped, the picture is cropped to the figure box and decoded as an SVG
 * image, then drawn into a canvas. Pixi Assets is not used: it keys by file, and one file has
 * three looks. The figure layer destroys the texture.
 */
export function createFigureRaster(app: Application): FigureRaster {
  const texts = new Map<CastId, Promise<string>>();
  const text = (file: CastId): Promise<string> => {
    let p = texts.get(file);
    if (!p) {
      const url = FIGURE_URLS.get(file);
      if (url === undefined) return Promise.reject(new Error("unknown figure file " + file));
      p = fetch(url).then((r) => {
        if (!r.ok) throw new Error(`figure file ${file}: HTTP ${r.status}`);
        return r.text();
      });
      p.catch(() => texts.delete(file));
      texts.set(file, p);
    }
    return p;
  };
  return {
    async load(spec) {
      const box = FIGURE_BOXES[spec.file];
      if (!box) throw new Error("no figure box for " + spec.file);
      const source = await text(spec.file);
      const res = figureResolution(
        app.screen.width,
        app.screen.height,
        app.renderer.resolution,
        spec.place.scale,
      );
      const px = { w: Math.max(1, Math.ceil(box.w * res)), h: Math.max(1, Math.ceil(box.h * res)) };
      const svg = cropFigure(dropHiddenLooks(applyLook(source, spec.look)), box, px);
      const img = new Image();
      const decoded = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("figure picture failed to decode: " + spec.file));
      });
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await decoded;
      const canvas = document.createElement("canvas");
      canvas.width = px.w;
      canvas.height = px.h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no 2d canvas for the figure raster");
      ctx.drawImage(img, 0, 0, px.w, px.h);
      return Texture.from(canvas);
    },
  };
}
