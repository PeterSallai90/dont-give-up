import { Container, Sprite, type Application, type Texture } from "pixi.js";
import type { DrawnFigure } from "../game/figure-display";
import { FIGURE_BOXES } from "../game/figure-placement";
import { coverFit } from "../game/scene-fit";

export interface FigureLayer {
  /** Shows exactly these figures, in this order; a texture that is not listed is kept. */
  draw(figures: readonly DrawnFigure<Texture>[]): void;
  /** The art has left for good: its sprite goes first, then its texture is destroyed. */
  release(art: Texture): void;
}

/**
 * The figures over the scene picture and under the intro (#107, ADR 0009 point 7): one container
 * at stage index 1, one sprite per art, placed by the top left of the figure box on the board
 * (the same cover fit as the backdrop) and refitted on a resize. The layer owns the textures it
 * is given and destroys them in release(). The stage is drawn on demand.
 */
export function createFigureLayer(app: Application): FigureLayer {
  const container = new Container();
  app.stage.addChildAt(container, Math.min(1, app.stage.children.length));
  const sprites = new Map<Texture, { sprite: Sprite; fig: DrawnFigure<Texture> }>();

  function fit(sprite: Sprite, fig: DrawnFigure<Texture>): void {
    const box = FIGURE_BOXES[fig.spec.file];
    if (!box) return;
    const f = coverFit(app.screen.width, app.screen.height);
    const p = fig.spec.place;
    const k = (f.scale * p.scale * box.w) / fig.art.width;
    const kv = (f.scale * p.scale * box.h) / fig.art.height;
    const left = p.flip ? p.x - (box.x + box.w - 800) * p.scale : p.x + (box.x - 800) * p.scale;
    const top = p.y + (box.y - 800) * p.scale;
    sprite.scale.x = p.flip ? -k : k;
    sprite.scale.y = kv;
    sprite.position.set(
      f.x + f.scale * (p.flip ? left + box.w * p.scale : left),
      f.y + f.scale * top,
    );
  }

  app.renderer.on("resize", () => {
    for (const e of sprites.values()) fit(e.sprite, e.fig);
    app.render();
  });

  return {
    draw(figures) {
      const listed = new Set(figures.map((f) => f.art));
      for (const [art, e] of sprites) {
        if (listed.has(art)) continue;
        container.removeChild(e.sprite);
        e.sprite.destroy();
        sprites.delete(art);
      }
      figures.forEach((fig, i) => {
        let e = sprites.get(fig.art);
        if (!e) {
          e = { sprite: new Sprite(fig.art), fig };
          sprites.set(fig.art, e);
        }
        e.fig = fig;
        e.sprite.alpha = fig.alpha;
        fit(e.sprite, fig);
        if (container.children[i] !== e.sprite) container.addChildAt(e.sprite, i);
      });
      app.render();
    },
    release(art) {
      const e = sprites.get(art);
      if (e) {
        container.removeChild(e.sprite);
        e.sprite.destroy();
        sprites.delete(art);
      }
      art.destroy(true);
    },
  };
}
