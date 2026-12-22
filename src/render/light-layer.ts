// The world light on the stage (#76): one white sprite with the tint and alpha of the sheet,
// drawn straight onto the canvas with the normal blending of the batch program. No texture, render
// pass or buffer of its own. The node is empty while there is nothing to draw.

import { Container, Sprite, Texture, type Application } from "pixi.js";
import { NO_SHEET, type Sheet } from "../game/world-light";

export interface LightLayer {
  readonly node: Container;
  /** The sheet on show now. */
  readonly sheet: Sheet;
  draw(sheet: Sheet): void;
  /** Covers the screen again after a resize. */
  fit(): void;
}

export function createLightLayer(app: Application): LightLayer {
  const node = new Container();
  let sprite: Sprite | undefined;
  let shown = NO_SHEET;
  function fit(): void {
    if (!sprite) return;
    sprite.width = app.screen.width;
    sprite.height = app.screen.height;
  }
  return {
    node,
    get sheet() {
      return shown;
    },
    draw(sheet) {
      shown = sheet;
      if (sheet.alpha <= 0) {
        if (sprite) {
          node.removeChild(sprite);
          sprite.destroy();
          sprite = undefined;
        }
        return;
      }
      if (!sprite) {
        sprite = new Sprite(Texture.WHITE);
        node.addChild(sprite);
        fit();
      }
      sprite.tint = sheet.colour;
      sprite.alpha = sheet.alpha;
    },
    fit,
  };
}
