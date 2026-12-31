// The picture of a round as DOM image layers (#21, #165): one decoded image per layer, placed once
// per size and then moved only with transform, opacity and visibility. Each image carries
// data-layer="<id>", by which the tools find it.
import type { Box } from "./layers";
import { placeBoard, type Size } from "./layout";

export interface ArtLayer {
  readonly id: string;
  /** The units of its own drawing; the round's view says where that is on the board. */
  readonly box: Box;
  readonly img: HTMLImageElement;
}

/**
 * One layer of the picture. x and y are offsets in board units from where it is drawn; scaleX and
 * scaleY are about its own anchor.
 */
export interface LayerState {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly opacity: number;
  readonly visible: boolean;
}

export interface LayerPlace {
  /** The box on the board. */
  readonly box: Box;
  /** The point of the box that scaling keeps in place, as shares of its width and height. */
  readonly anchor: { readonly x: number; readonly y: number };
  /** Laid out this much larger than drawn, so stretching it never blurs it. */
  readonly largest: number;
  /** A layer that moves gets its own compositor layer. */
  readonly moving: boolean;
}

export interface BoardView {
  /** The size of the picture element in css px. */
  resize(w: number, h: number): void;
  show(layers: readonly LayerState[]): void;
}

interface Part extends LayerPlace {
  readonly id: string;
  readonly img: HTMLImageElement;
  drawn: string;
}

function part({ id, img }: ArtLayer, place: LayerPlace): Part {
  const { anchor } = place;
  img.alt = "";
  img.draggable = false;
  img.className = "round__layer";
  img.setAttribute("data-layer", id);
  img.style.visibility = "hidden";
  img.style.transformOrigin = `${anchor.x * 100}% ${anchor.y * 100}%`;
  if (place.moving) img.style.willChange = "transform";
  return { ...place, id, img, drawn: "" };
}

/** The art is in paint order. */
export function createBoardView(
  picture: HTMLElement,
  art: readonly ArtLayer[],
  board: Size,
  safe: Box,
  place: (layer: ArtLayer) => LayerPlace,
): BoardView {
  const parts = art.map((layer) => part(layer, place(layer)));
  for (const p of parts) picture.append(p.img);
  let scale = 0;
  let layers: readonly LayerState[] = [];

  function draw(): void {
    for (const p of parts) {
      const s = layers.find((layer) => layer.id === p.id);
      const visible = s !== undefined && s.visible && s.opacity > 0;
      const transform = visible
        ? `translate(${(s.x * scale).toFixed(2)}px, ${(s.y * scale).toFixed(2)}px) ` +
          `scale(${(s.scaleX / p.largest).toFixed(4)}, ${(s.scaleY / p.largest).toFixed(4)})`
        : "";
      const opacity = visible ? String(s.opacity) : "";
      const next = `${String(visible)} ${opacity} ${transform}`;
      if (next === p.drawn) continue;
      p.drawn = next;
      p.img.style.visibility = visible ? "visible" : "hidden";
      if (!visible) continue;
      p.img.style.opacity = opacity;
      p.img.style.transform = transform;
    }
  }

  return {
    resize(w, h) {
      if (!(w > 0 && h > 0)) return;
      const at = placeBoard({ w, h }, board, safe);
      scale = at.scale;
      for (const p of parts) {
        const width = p.box.w * scale * p.largest;
        const height = p.box.h * scale * p.largest;
        const x = at.x + (p.box.x + p.anchor.x * p.box.w) * scale - p.anchor.x * width;
        const y = at.y + (p.box.y + p.anchor.y * p.box.h) * scale - p.anchor.y * height;
        Object.assign(p.img.style, {
          left: `${x}px`,
          top: `${y}px`,
          width: `${width}px`,
          height: `${height}px`,
        });
        p.drawn = "";
      }
      draw();
    },
    show(next) {
      layers = next;
      draw();
    },
  };
}
