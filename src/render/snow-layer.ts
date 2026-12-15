import { Container, Graphics, Sprite, type Application, type Texture } from "pixi.js";
import type { Flake, SnowView } from "../game/snow";
import { SNOW_COLOUR, SNOW_MAX_FLAKES } from "../game/snow-values";

/** The texture is a round dot this many px wide; the sprites scale it to the flake size. */
const DOT_PX = 16;

export interface SnowLayer extends SnowView {
  /** Above the backdrop and under the stills; never scaled, moved or interactive. */
  readonly container: Container;
  /** True when a set has not been drawn yet. */
  readonly dirty: boolean;
  /** The picture's own draw has drawn this layer too. */
  clean(): void;
}

/**
 * The snow of the intro (#100): one small round texture made once and a pool of at most
 * SNOW_MAX_FLAKES sprites that share it (one batched draw). The model puts the flakes where
 * they are; this only shows them. end() is final and leaves nothing behind.
 */
export function createSnowLayer(app: Application): SnowLayer {
  const container = new Container();
  container.eventMode = "none";
  container.interactiveChildren = false;
  const dot = new Graphics().circle(DOT_PX / 2, DOT_PX / 2, DOT_PX / 2).fill(0xffffff);
  const texture: Texture = app.renderer.generateTexture(dot);
  dot.destroy();
  const pool: Sprite[] = [];
  for (let i = 0; i < SNOW_MAX_FLAKES; i++) {
    const s = new Sprite(texture);
    s.anchor = 0.5;
    s.tint = SNOW_COLOUR;
    s.visible = false;
    container.addChild(s);
    pool.push(s);
  }
  let dirty = false;
  let ended = false;

  return {
    container,
    get dirty() {
      return dirty;
    },
    clean() {
      dirty = false;
    },
    size: () => ({ width: app.screen.width, height: app.screen.height }),
    set(flakes: readonly Flake[], alpha: number) {
      if (ended) return;
      container.alpha = alpha;
      pool.forEach((s, i) => {
        const f = flakes[i];
        if (!f) {
          s.visible = false;
          return;
        }
        s.visible = true;
        s.position.set(f.x, f.y);
        s.width = f.size;
        s.height = f.size;
        s.alpha = f.alpha;
      });
      dirty = true;
    },
    render() {
      if (ended || !dirty) return;
      dirty = false;
      // A fade of the backdrop already draws every frame.
      if (!app.ticker.started) app.render();
    },
    end() {
      if (ended) return;
      ended = true;
      dirty = false;
      container.removeFromParent();
      for (const s of pool) s.destroy();
      container.destroy();
      texture.destroy(true);
    },
  };
}
