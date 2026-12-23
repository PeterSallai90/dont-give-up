import {
  DOMAdapter,
  ExtensionType,
  ImageSource,
  LoaderParserPriority,
  createTexture,
  extensions,
  type Texture,
} from "pixi.js";
import { sceneVariant, type SceneVariant } from "../game/scene-variant";
import { splitSvg, type SvgCut } from "../game/svg-parts";

// A Pixi loader parser that loads a big scene picture in two parts (#93, D36 per part): the same
// result as Pixi's loadSvg (one canvas, one texture), but the browser decodes the two halves of the
// SVG in two separate tasks, so no single task is long. The parts are decoded one after the other
// with a real task end between them; the canvas is made and both parts are drawn into it only when
// both are decoded, in the task of part 2 (drawn in separate tasks the picture would differ at the
// overlapping edges), so a half picture can never exist.
//
// The same parser loads the picture of a hope band (#76) or a minigame result (#89): the variant is
// made from the whole file text before the split, in one part for a picture that has no cut.

export interface PartsData {
  resolution: number;
  width: number;
  height: number;
  /** Without it the picture loads in one part. */
  cut?: SvgCut;
  variant?: SceneVariant;
}

export interface PartsDeps<C, I> {
  /** One fetch; an HTTP error rejects. */
  text(url: string): Promise<string>;
  /** A data URI and img.decode(), as Pixi does. */
  decode(svg: string): Promise<I>;
  canvas(w: number, h: number): C;
  draw(canvas: C, img: I, w: number, h: number): void;
  /** Gives the memory of a canvas back (width and height 0). */
  free(canvas: C): void;
  /** Resolves in a later browser task (not a microtask); the default is setTimeout 0. */
  nextTask?(): Promise<void>;
}

/**
 * Fetches the file, splits it, decodes the parts one after the other (with nextTask between them),
 * then makes the canvas and draws all parts into it. No retry: a part that fails rejects the whole
 * load and nothing stays behind.
 */
export async function drawInParts<C, I>(
  url: string,
  data: PartsData,
  deps: PartsDeps<C, I>,
): Promise<C> {
  // The cache key of a variant ends in its name (#steady, #low+patch_fair); the file is the same.
  const text = await deps.text(url.split("#")[0] as string);
  const svg = data.variant === undefined ? text : sceneVariant(text, data.variant);
  const parts = data.cut === undefined ? [svg] : splitSvg(svg, data.cut);
  const images: I[] = [];
  for (const [i, part] of parts.entries()) {
    if (i > 0) await (deps.nextTask?.() ?? nextBrowserTask());
    images.push(await deps.decode(part));
  }
  const w = data.width * data.resolution;
  const h = data.height * data.resolution;
  const canvas = deps.canvas(Math.ceil(w), Math.ceil(h));
  try {
    for (const img of images) deps.draw(canvas, img, w, h);
  } catch (err) {
    deps.free(canvas);
    throw err;
  }
  return canvas;
}

const nextBrowserTask = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

const PARSER_NAME = "svgParts";

function freeCanvas(canvas: { width: number; height: number }): void {
  canvas.width = 0;
  canvas.height = 0;
}

function browserDeps(): PartsDeps<HTMLCanvasElement, HTMLImageElement> {
  const adapter = DOMAdapter.get();
  return {
    async text(url) {
      const response = await adapter.fetch(url);
      if (!response.ok) throw new Error("HTTP " + response.status + " for " + url);
      return await response.text();
    },
    async decode(svg) {
      const image = adapter.createImage() as HTMLImageElement;
      image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      image.crossOrigin = "anonymous";
      await image.decode();
      return image;
    },
    canvas: (w, h) => adapter.createCanvas(w, h) as HTMLCanvasElement,
    draw(canvas, img, w, h) {
      const context = canvas.getContext("2d");
      if (!context) throw new Error("no 2d context");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(img, 0, 0, w, h);
    },
    free: freeCanvas,
    nextTask: nextBrowserTask,
  };
}

const svgParts = {
  extension: {
    type: ExtensionType.LoadParser,
    priority: LoaderParserPriority.Low,
    name: PARSER_NAME,
  },
  name: PARSER_NAME,
  id: PARSER_NAME,
  /** Never picked by Pixi on its own: only a load that asks for it by name comes here. */
  test: (): boolean => false,
  async load(url: string, asset: { data: PartsData }, loader: unknown): Promise<Texture> {
    const canvas = await drawInParts(url, asset.data, browserDeps());
    const base = new ImageSource({
      resource: canvas,
      alphaMode: "premultiply-alpha-on-upload",
      resolution: asset.data.resolution,
    });
    // Pixi's own helper wires the texture to the Assets cache, as loadSvg does.
    return createTexture(base, loader as never, url);
  },
  unload(texture: Texture): void {
    const canvas = texture.source.resource as HTMLCanvasElement | undefined;
    texture.destroy(true);
    if (canvas) freeCanvas(canvas);
  },
};

let registered = false;

/** Adds the parser to Pixi's Assets once. */
export function registerSvgPartsParser(): void {
  if (registered) return;
  registered = true;
  extensions.add(svgParts);
}
