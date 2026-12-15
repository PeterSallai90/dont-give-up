import { AlphaFilter, Container, Sprite, Texture, type Application } from "pixi.js";
import { boardView } from "../game/intro-motion";
import { WHITE } from "../game/intro-motion-values";
import type { Beat, IntroFrame } from "../game/intro-player";
import { SCENE_BOARD } from "../game/scene-art";
import { warmUpRenderer, type SceneLayer } from "./scene-layer";
import { createSnowLayer, type SnowLayer } from "./snow-layer";

export interface IntroStage {
  load(beat: Beat): Promise<Texture>;
  release(art: Texture): void;
  draw(frame: IntroFrame, still: (beat: Beat) => Texture | undefined): void;
  settle(): void;
  /** The snow layer (#100), made once per stage and put between the backdrop and the stills. */
  snow(): SnowLayer;
  end(): void;
}

/**
 * Draws an IntroFrame (#19); one stage per intro, end() is final: the stills in a container above
 * the backdrop, the white on top. One board view is computed per frame and given to the backdrop
 * (through the layer) and to the still container in the same call, so they never move apart
 * (ADR 0007 point 6).
 *
 * What is the same in two pictures stays solid. 3 to 4: both stills are mixed in their own layer
 * (one AlphaFilter, blend mode "add"), so the same cart added to itself is the cart. 4 to 5:
 * still 4 goes between the two backdrops at full strength, in a guest container of the scene
 * layer, and cart_camp fades in over it. Both only in transition frames with both textures, so
 * reduced motion (no transition frames) stays a cut.
 *
 * The snow layer (#100) sits between the backdrop and the stills, so under the beat-2 white; it is
 * never inside the board view or the guest container, so the shake and the pan do not move it.
 */
export function createIntroStage(app: Application, layer: SceneLayer): IntroStage {
  const stills = new Container();
  // The guest of the scene layer for still 4 in the transition 4 to 5.
  const left = new Container();
  const white = new Sprite(Texture.WHITE);
  white.tint = WHITE.colour;
  white.visible = false;
  app.stage.addChild(stills, white);
  const sprites = new Map<Texture, Sprite>();
  let shownKey = "";
  let over = false;
  let viewSet = false;
  let again: (() => void) | undefined;
  let snowLayer: SnowLayer | undefined;
  const onResize = (): void => again?.();
  app.renderer.on("resize", onResize);

  // One filter per stage, made when first needed: the warm-up or the first mix.
  let filter: AlphaFilter | undefined;
  let filterOn = false;
  const mixFilter = (): AlphaFilter =>
    (filter ??= new AlphaFilter({ alpha: 1, resolution: "inherit" }));
  // 4 to 5: undefined (not asked yet), in (still 4 is in the guest), out (it fades above), done.
  let guest: "in" | "out" | "done" | undefined;
  let retried = false;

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
    s.removeFromParent();
    s.destroy();
  }

  function takeGuestOut(): void {
    left.removeFromParent();
    // A hitch must not leave cart_camp half faded without still 4 under it.
    layer.settle();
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
      // So is the first link of the program of the mix (3 to 4).
      if (beat === 4) {
        try {
          warmUpRenderer(app.renderer, mixFilter());
        } catch (e) {
          console.warn("intro mix warm-up failed", e);
        }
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
      // The beats are in the key: the first frame of a transition looks like the last of the beat.
      const key = JSON.stringify([
        w,
        h,
        view,
        frame.stills,
        frame.white,
        frame.beat,
        frame.motion.from.beat,
      ]);
      if (key === shownKey) {
        // Only the snow may have changed.
        snowLayer?.render();
        return;
      }
      shownKey = key;
      layer.setView(view);
      viewSet = true;
      stills.position.set(view.x, view.y);
      stills.scale.set(view.scale);
      left.position.set(view.x, view.y);
      left.scale.set(view.scale);

      // Two stills that overlap in a transition, both textures there.
      const oldTex =
        frame.beat === 4 || frame.beat === 5 ? still((frame.beat - 1) as Beat) : undefined;
      const newTex = oldTex ? still(frame.beat) : undefined;
      const oldF = frame.stills.find((f) => f.beat === frame.beat - 1);
      const newF = frame.stills.find((f) => f.beat === frame.beat);
      const mix34 = !!(
        frame.beat === 4 &&
        oldTex &&
        newTex &&
        oldF &&
        newF &&
        frame.motion.mix > 0
      );
      // 4 to 5 counts from the first frame of the transition (mix 0, still 4 alone): the backdrop
      // may already be fading in, and still 4 must be under it from its first pixel.
      const trans45 = !!(
        frame.beat === 5 &&
        frame.motion.from.beat === 4 &&
        oldTex &&
        newTex &&
        oldF
      );
      if (trans45 && guest === undefined) {
        let ok = false;
        try {
          ok = layer.under(left);
        } catch (e) {
          console.warn("intro still 4 could not go under the backdrop", e);
        }
        if (ok) guest = "in";
        else if (frame.motion.mix > 0) guest = "out";
        else if (!retried) {
          // The backdrop is wanted in this very task and shows a microtask later: ask once more.
          retried = true;
          queueMicrotask(() => {
            if (!over && guest === undefined) again?.();
          });
        }
      }
      if (!trans45 && guest === "in") {
        takeGuestOut();
        guest = "done";
      } else if (!trans45 && guest === "out") guest = "done";

      if (mix34 !== filterOn) {
        stills.filters = mix34 ? [mixFilter()] : null;
        filterOn = mix34;
      }

      const live = new Set<Texture>();
      for (const f of frame.stills) {
        const tex = still(f.beat);
        if (!tex) continue;
        live.add(tex);
        const s = sprite(tex);
        let alpha = f.alpha;
        if (mix34 && tex === oldTex && newF) alpha = Math.min(f.alpha, 1 - newF.alpha);
        const inGuest = trans45 && guest === "in" && tex === oldTex;
        if (inGuest) alpha = Math.min(1, f.alpha / (1 - frame.motion.mix));
        const parent = inGuest ? left : stills;
        if (s.parent !== parent) parent.addChild(s);
        s.alpha = alpha;
        s.visible = true;
      }
      for (const [tex, s] of sprites) {
        if (!live.has(tex)) s.visible = false;
        const blend = mix34 && (tex === oldTex || tex === newTex) ? "add" : "normal";
        if (s.blendMode !== blend) s.blendMode = blend;
      }
      white.visible = frame.white > 0;
      white.alpha = frame.white;
      white.width = w;
      white.height = h;
      // A fade of the backdrop already draws every frame; otherwise draw once.
      if (!app.ticker.started) app.render();
      snowLayer?.clean();
    },
    snow() {
      // After end() the stage is torn down;
      // the session's buildSnow catches this and marks snow broken.
      if (over) throw new Error("intro stage ended");
      if (!snowLayer) {
        // Before the stills, so the stills and the white stay above it.
        const at = app.stage.getChildIndex(stills);
        const made = createSnowLayer(app);
        const endMade = made.end.bind(made);
        // An ended layer is dead for good: the next snow() makes a new one in the same place.
        made.end = () => {
          endMade();
          if (snowLayer === made) snowLayer = undefined;
        };
        app.stage.addChildAt(made.container, at);
        snowLayer = made;
      }
      return snowLayer;
    },
    settle: () => layer.settle(),
    end() {
      if (over) return;
      over = true;
      app.renderer.off("resize", onResize);
      try {
        snowLayer?.end();
      } catch (e) {
        console.warn("intro snow failed to let go", e);
      }
      // Only a stage that set the board view clears it (a later intro may own it by now).
      if (viewSet) layer.setView(undefined);
      // The guest and the filter go before the sprites and containers are destroyed.
      left.removeFromParent();
      if (filterOn) stills.filters = null;
      filterOn = false;
      for (const [tex, s] of [...sprites]) {
        s.blendMode = "normal";
        drop(tex);
      }
      app.stage.removeChild(stills, white);
      stills.destroy();
      left.destroy();
      white.destroy();
      try {
        filter?.destroy();
      } catch (e) {
        console.warn("intro filter failed to let go", e);
      }
      app.render();
    },
  };
}
