import { Container, Sprite, Texture, type Application } from "pixi.js";
import { boardView } from "../game/intro-motion";
import { WHITE } from "../game/intro-motion-values";
import type { Beat, IntroFrame } from "../game/intro-player";
import { SCENE_BOARD } from "../game/scene-art";
import type { SceneLayer } from "./scene-layer";

export interface IntroStage {
  load(beat: Beat): Promise<Texture>;
  release(art: Texture): void;
  draw(frame: IntroFrame, still: (beat: Beat) => Texture | undefined): void;
  settle(): void;
  end(): void;
}

/**
 * Draws an IntroFrame (#19); one stage per intro, end() is final: the stills in a container above
 * the backdrop, the white on top. One board view is computed per frame and given to the backdrop
 * (through the layer) and to the still container in the same call, so they never move apart
 * (ADR 0007 point 6).
 */
export function createIntroStage(app: Application, layer: SceneLayer): IntroStage {
  const stills = new Container();
  const white = new Sprite(Texture.WHITE);
  white.tint = WHITE.colour;
  white.visible = false;
  app.stage.addChild(stills, white);
  const sprites = new Map<Texture, Sprite>();
  let shownKey = "";
  let over = false;
  let viewSet = false;
  let again: (() => void) | undefined;
  const onResize = (): void => again?.();
  app.renderer.on("resize", onResize);

  function sprite(tex: Texture): Sprite {
    let s = sprites.get(tex);
    if (!s) {
      s = new Sprite(tex);
      s.scale.set(SCENE_BOARD.w / tex.width);
      sprites.set(tex, s);
      stills.addChild(s);
    }
    return s;
  }

  function drop(tex: Texture): void {
    const s = sprites.get(tex);
    if (!s) return;
    sprites.delete(tex);
    stills.removeChild(s);
    s.destroy();
  }

  return {
    async load(beat) {
      const tex = await layer.load("beat_" + String(beat) + ".svg");
      // The GPU upload is done now, not in the first frame of the transition.
      try {
        const textures = app.renderer.texture as { initSource?(source: unknown): void };
        textures.initSource?.(tex.source);
      } catch (e) {
        console.warn("intro still upload failed", e);
      }
      return tex;
    },
    release(art) {
      drop(art);
      layer.release(art);
    },
    draw(frame, still) {
      if (over) return;
      again = () => {
        shownKey = "";
        this.draw(frame, still);
      };
      const w = app.screen.width;
      const h = app.screen.height;
      const view = boardView(w, h, frame.motion);
      const key = JSON.stringify([w, h, view, frame.stills, frame.white]);
      if (key === shownKey) return;
      shownKey = key;
      layer.setView(view);
      viewSet = true;
      stills.position.set(view.x, view.y);
      stills.scale.set(view.scale);
      const live = new Set<Texture>();
      for (const f of frame.stills) {
        const tex = still(f.beat);
        if (!tex) continue;
        live.add(tex);
        const s = sprite(tex);
        s.alpha = f.alpha;
        s.visible = true;
      }
      for (const [tex, s] of sprites) if (!live.has(tex)) s.visible = false;
      white.visible = frame.white > 0;
      white.alpha = frame.white;
      white.width = w;
      white.height = h;
      // A fade of the backdrop already draws every frame; otherwise draw once.
      if (!app.ticker.started) app.render();
    },
    settle: () => layer.settle(),
    end() {
      if (over) return;
      over = true;
      app.renderer.off("resize", onResize);
      // Only a stage that set the board view clears it (a later intro may own it by now).
      if (viewSet) layer.setView(undefined);
      for (const tex of [...sprites.keys()]) drop(tex);
      app.stage.removeChild(stills, white);
      stills.destroy();
      white.destroy();
      app.render();
    },
  };
}
