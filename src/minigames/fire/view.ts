// The picture of the fire round as DOM image layers (#21): one decoded image per group, placed once
// per size and then moved only with transform, opacity and visibility.
import { placeBoard } from "../round/layout";
import type { ArtLayer } from "./art";
import { FIRE_BOARD, FIRE_FLAME_Y, FIRE_MIRA, FIRE_SAFE } from "./art-values";
import type { LayerState } from "./picture";

/** A flame is laid out this much larger than drawn, so stretching it never blurs it. */
const LARGEST: Readonly<Record<string, number>> = {
  flame_low: 2,
  flame_right: 1.4,
  flame_high: 1.2,
};
/** The groups that move; each gets its own compositor layer. */
const MOVING = /^(flame_|smoke_|breath_|draught)/u;
/** Where the flames stand on the board. */
const FLAME_FOOT_X = 770;

export interface FireView {
  /** The size of the picture element in css px. */
  resize(w: number, h: number): void;
  show(layers: readonly LayerState[]): void;
}

interface Part {
  readonly id: string;
  readonly img: HTMLImageElement;
  /** The box on the board. */
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  /** The point of the box that scaling keeps in place, as shares of its width and height. */
  readonly anchor: { readonly x: number; readonly y: number };
  readonly largest: number;
  drawn: string;
}

function part({ id, box, img }: ArtLayer): Part {
  // Mira and her soot are drawn in her own units.
  const onBoard =
    id === "mira" || id === "soot_face"
      ? {
          x: box.x * FIRE_MIRA.scale + FIRE_MIRA.x,
          y: box.y * FIRE_MIRA.scale + FIRE_MIRA.y,
          w: box.w * FIRE_MIRA.scale,
          h: box.h * FIRE_MIRA.scale,
        }
      : box;
  let anchor = { x: 0.5, y: 0.5 };
  if (id.startsWith("flame_")) {
    anchor = { x: (FLAME_FOOT_X - box.x) / box.w, y: (FIRE_FLAME_Y.at0 - box.y) / box.h };
  } else if (id === "breath_blow") {
    // The puffs start at her mouth, at the right end.
    anchor = { x: 1, y: 0.5 };
  }
  img.alt = "";
  img.draggable = false;
  img.className = "round__layer";
  img.style.visibility = "hidden";
  img.style.transformOrigin = `${anchor.x * 100}% ${anchor.y * 100}%`;
  if (MOVING.test(id)) img.style.willChange = "transform";
  return { id, img, box: onBoard, anchor, largest: LARGEST[id] ?? 1, drawn: "" };
}

export function createFireView(picture: HTMLElement, art: readonly ArtLayer[]): FireView {
  const parts = art.map(part);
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
      const at = placeBoard({ w, h }, FIRE_BOARD, FIRE_SAFE);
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
