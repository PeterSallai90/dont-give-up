import {
  Assets,
  Container,
  RenderTexture,
  Sprite,
  Texture,
  type Application,
  type Filter,
  type Renderer,
} from "pixi.js";
import type { BoardView } from "../game/intro-motion";
import { coverFit } from "../game/scene-fit";
import { SCENE_BOARD, sceneLoadData } from "../game/scene-art";
import { TWO_PART_FILES } from "../game/svg-parts";
import { registerSvgPartsParser } from "./svg-parts-loader";

/**
 * Moves the first WebGL program link out of the first scene fade: draws one 1x1 opaque sprite
 * into a 1x1 off-screen texture, so nothing shows and the ticker is untouched. With a filter the
 * sprite is drawn through it, so the filter's program is linked here and not in a fade (#19).
 */
export function warmUpRenderer(renderer: Renderer, filter?: Filter): void {
  const sprite = new Sprite(Texture.WHITE);
  if (filter) sprite.filters = [filter];
  const target = RenderTexture.create({ width: 1, height: 1 });
  try {
    renderer.render({ container: sprite, target });
  } finally {
    sprite.destroy();
    target.destroy(true);
  }
}

export interface SceneLayer {
  load(file: string): Promise<Texture>;
  show(art: Texture | null, fadeMs: number): void;
  release(art: Texture): void;
  reducedMotion(): boolean;
  /** A running fade jumps to its end (#19). */
  settle(): void;
  /** The view of the board for both pictures; undefined is the plain cover fit (#19). No draw. */
  setView(view: BoardView | undefined): void;
  /**
   * Puts c right under the picture that is fading in (#19); false, and nothing moves, when none
   * is. The guest is not fitted by the layer: its owner gives it a view. The owner takes it out.
   */
  under(c: Container): boolean;
}

/**
 * The scene picture under the DOM text (ADR 0004): at most two sprites (the shown one and, during a
 * fade, the outgoing one). The fade runs on the Pixi ticker; the ticker only runs during a fade,
 * the rest of the time the stage is drawn on demand.
 */
export function createSceneLayer(app: Application, urls: ReadonlyMap<string, string>): SceneLayer {
  registerSvgPartsParser();
  const container = new Container();
  app.stage.addChildAt(container, 0);
  const urlOf = new Map<Texture, string>();
  // Users per file: the old and the new intro can both hold one file. The file is unloaded when the
  // last user lets go, and a load made while that unload runs waits for it, so nobody ever gets a
  // texture that is being destroyed.
  const files = new Map<string, { users: number; unloading: Promise<void> | undefined }>();
  function entry(url: string): { users: number; unloading: Promise<void> | undefined } {
    let e = files.get(url);
    if (!e) {
      e = { users: 0, unloading: undefined };
      files.set(url, e);
    }
    return e;
  }
  function letGo(url: string): void {
    const e = entry(url);
    e.users = Math.max(0, e.users - 1);
    if (e.users > 0) return;
    const run = Assets.unload(url)
      .catch(() => undefined)
      .then(() => {
        if (e.unloading === run) e.unloading = undefined;
        if (e.users === 0 && !e.unloading) files.delete(url);
      });
    e.unloading = run;
  }
  let current: { sprite: Sprite; tex: Texture } | undefined;
  let outgoing: { sprite: Sprite; tex: Texture } | undefined;
  let fade: { elapsed: number; total: number } | undefined;
  let view: BoardView | undefined;

  const reducedMotion = (): boolean =>
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fit(sprite: Sprite, tex: Texture): void {
    const f = view ?? coverFit(app.screen.width, app.screen.height);
    const k = (f.scale * SCENE_BOARD.w) / tex.width;
    sprite.scale.set(k);
    sprite.position.set(f.x, f.y);
  }

  function drop(e: { sprite: Sprite; tex: Texture } | undefined): void {
    if (!e) return;
    container.removeChild(e.sprite);
    e.sprite.destroy();
    release(e.tex);
  }

  function release(tex: Texture): void {
    const url = urlOf.get(tex);
    if (url === undefined) return;
    letGo(url);
    // The texture stays known while other users hold the same file.
    if (entry(url).users === 0) urlOf.delete(tex);
  }

  function tick(): void {
    if (!fade || !current) return;
    fade.elapsed += app.ticker.deltaMS;
    current.sprite.alpha = Math.min(1, fade.elapsed / fade.total);
    if (fade.elapsed >= fade.total) finishFade();
  }

  function finishFade(): void {
    if (!fade) return;
    fade = undefined;
    app.ticker.remove(tick);
    app.ticker.stop();
    if (current) current.sprite.alpha = 1;
    drop(outgoing);
    outgoing = undefined;
    app.render();
  }

  app.renderer.on("resize", () => {
    for (const e of [current, outgoing]) if (e) fit(e.sprite, e.tex);
    app.render();
  });

  return {
    reducedMotion,
    settle: finishFade,
    setView(next) {
      view = next;
      for (const e of [current, outgoing]) if (e) fit(e.sprite, e.tex);
    },
    under(c) {
      if (!fade || !current) return false;
      container.addChildAt(c, container.getChildIndex(current.sprite));
      return true;
    },
    async load(file) {
      const url = urls.get(file);
      if (url === undefined) throw new Error("unknown scene file " + file);
      const f = coverFit(app.screen.width, app.screen.height);
      const resolution = Math.min(2, Math.ceil(f.scale * app.renderer.resolution * 4) / 4);
      const e = entry(url);
      e.users++;
      try {
        await e.unloading;
        const cut = TWO_PART_FILES.get(file);
        const tex = await Assets.load<Texture>(
          cut === undefined
            ? { src: url, parser: "loadSvg", data: sceneLoadData(resolution) }
            : { src: url, parser: "svgParts", data: { ...sceneLoadData(resolution), cut } },
        );
        urlOf.set(tex, url);
        return tex;
      } catch (err) {
        letGo(url);
        throw err;
      }
    },
    show(art, fadeMs) {
      if (art !== null && current?.tex === art) return;
      if (art !== null && outgoing?.tex === art && current) {
        // Back to the picture that is fading out: keep it, drop the one fading in.
        fade = undefined;
        app.ticker.remove(tick);
        app.ticker.stop();
        drop(current);
        current = outgoing;
        outgoing = undefined;
        current.sprite.alpha = 1;
        app.render();
        return;
      }
      finishFade();
      drop(outgoing);
      outgoing = current;
      current = undefined;
      if (art === null) {
        drop(outgoing);
        outgoing = undefined;
        app.render();
        return;
      }
      const sprite = new Sprite(art);
      fit(sprite, art);
      container.addChild(sprite);
      current = { sprite, tex: art };
      if (fadeMs <= 0) {
        drop(outgoing);
        outgoing = undefined;
        app.render();
        return;
      }
      sprite.alpha = 0;
      fade = { elapsed: 0, total: fadeMs };
      app.ticker.add(tick);
      app.ticker.start();
    },
    release(tex) {
      if (current?.tex === tex || outgoing?.tex === tex) return;
      release(tex);
    },
  };
}
