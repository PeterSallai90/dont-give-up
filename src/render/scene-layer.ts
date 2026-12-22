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
import type { HopeBand } from "../game/hope-band";
import type { BoardView } from "../game/intro-motion";
import { coverFit } from "../game/scene-fit";
import { SCENE_BOARD, sceneLoadData } from "../game/scene-art";
import { TWO_PART_FILES } from "../game/svg-parts";
import type { SceneVariant } from "../game/scene-variant";
import {
  lightSheet,
  mixSheets,
  NO_SHEET,
  worldLight,
  type LightForm,
  type Sheet,
} from "../game/world-light";
import { createLightLayer, type LightLayer } from "./light-layer";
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
  /** A variant is its own texture, at the pixel size of the first load of the file (#76). */
  load(file: string, variant?: SceneVariant): Promise<Texture>;
  /**
   * The picture and the world light of the band over it, in one fade (#76). The same picture with
   * another band fades only the light. Without a band, and on the flat colour, there is no light.
   */
  show(art: Texture | null, fadeMs: number, band?: HopeBand, form?: LightForm): void;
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
 * fade, the outgoing one), and the world light as the stage child right after them (#76, ADR 0009
 * point 7; the figure layer goes between the two). The fade runs on the Pixi ticker; the ticker
 * only runs during a fade, the rest of the time the stage is drawn on demand.
 */
export function createSceneLayer(app: Application, urls: ReadonlyMap<string, string>): SceneLayer {
  registerSvgPartsParser();
  const container = new Container();
  app.stage.addChildAt(container, 0);
  const light = createLightLayer(app);
  app.stage.addChildAt(light.node, 1);
  // Per file: every variant is drawn at the size of the first load (#76 AC 30).
  const sizeOf = new Map<string, number>();
  const urlOf = new Map<Texture, string>();
  // Users per file: the old and the new intro can both hold one file. The file is unloaded when the
  // last user lets go, and a load made while that unload runs waits for it, so nobody ever gets a
  // texture that is being destroyed.
  interface FileEntry {
    users: number;
    unloading: Promise<void> | undefined;
    /** The load of the users now; a further user takes it over without a call of its own. */
    loading?: Promise<Texture> | undefined;
  }
  const files = new Map<string, FileEntry>();
  function entry(url: string): FileEntry {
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
    e.loading = undefined;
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
  let fade:
    | {
        elapsed: number;
        total: number;
        /** False: only the light fades. */
        picture: boolean;
        from: Sheet;
        to: Sheet;
      }
    | undefined;
  /** The band of the light on show, or the one it fades to, and its form. */
  let band: HopeBand | undefined;
  let form: LightForm = "outside";
  /** The old light under the guest of the intro, right below it (#76 AC 25). */
  let oldLight: LightLayer | undefined;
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

  const sheetFor = (b: HopeBand | undefined, f: LightForm): Sheet =>
    b === undefined ? NO_SHEET : lightSheet(worldLight(b, f));

  const usersOf = (tex: Texture): number => {
    const url = urlOf.get(tex);
    return url === undefined ? 0 : entry(url).users;
  };

  function assetOf(
    url: string,
    file: string,
    variant: SceneVariant | undefined,
    resolution: number,
  ): Promise<Texture> {
    const cut = TWO_PART_FILES.get(file);
    if (cut === undefined && variant === undefined)
      return Assets.load<Texture>({
        src: url,
        parser: "loadSvg",
        data: sceneLoadData(resolution),
      });
    const data = {
      ...sceneLoadData(resolution),
      ...(cut === undefined ? {} : { cut }),
      ...(variant === undefined ? {} : { variant }),
    };
    return Assets.load<Texture>({ src: url, parser: "svgParts", data });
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
    const p = Math.min(1, fade.elapsed / fade.total);
    if (fade.picture) current.sprite.alpha = p;
    light.draw(mixSheets(fade.from, fade.to, p));
    if (fade.elapsed >= fade.total) finishFade();
  }

  /** Ends the running fade where it stands: the ticker stops and the old light goes. */
  function stopFade(): void {
    fade = undefined;
    app.ticker.remove(tick);
    app.ticker.stop();
    if (oldLight) {
      container.removeChild(oldLight.node);
      oldLight.draw(NO_SHEET);
      oldLight.node.destroy();
      oldLight = undefined;
    }
  }

  function startFade(total: number, picture: boolean, from: Sheet, to: Sheet): void {
    fade = { elapsed: 0, total, picture, from, to };
    light.draw(from);
    app.ticker.add(tick);
    app.ticker.start();
  }

  function finishFade(): void {
    if (!fade) return;
    light.draw(fade.to);
    stopFade();
    if (current) current.sprite.alpha = 1;
    drop(outgoing);
    outgoing = undefined;
    app.render();
  }

  app.renderer.on("resize", () => {
    for (const e of [current, outgoing]) if (e) fit(e.sprite, e.tex);
    light.fit();
    oldLight?.fit();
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
      if (!fade?.picture || !current) return false;
      const at = container.getChildIndex(current.sprite);
      container.addChildAt(c, at);
      // The guest is a picture from before: the old light stays right below it, and the light
      // over it comes in from nothing with the new picture.
      if (fade.from.alpha > 0) {
        oldLight = createLightLayer(app);
        oldLight.draw(fade.from);
        container.addChildAt(oldLight.node, at);
        fade.from = NO_SHEET;
        light.draw(NO_SHEET);
      }
      return true;
    },
    async load(file, variant) {
      const asset = urls.get(file);
      if (asset === undefined) throw new Error("unknown scene file " + file);
      // The variant is part of the cache key; the loader cuts it off before the fetch.
      const url = variant === undefined ? asset : asset + "#" + variant;
      let resolution = sizeOf.get(file);
      if (resolution === undefined) {
        const f = coverFit(app.screen.width, app.screen.height);
        resolution = Math.min(2, Math.ceil(f.scale * app.renderer.resolution * 4) / 4);
        sizeOf.set(file, resolution);
      }
      const e = entry(url);
      e.users++;
      try {
        await e.unloading;
        e.loading ??= assetOf(url, file, variant, resolution);
        const tex = await e.loading;
        urlOf.set(tex, url);
        return tex;
      } catch (err) {
        e.loading = undefined;
        letGo(url);
        throw err;
      }
    },
    show(art, fadeMs, next, nextForm = "outside") {
      if (art !== null && current?.tex === art) {
        if (next === band && nextForm === form) return;
        // Only the light changes.
        finishFade();
        band = next;
        form = nextForm;
        if (fadeMs <= 0) {
          light.draw(sheetFor(next, form));
          app.render();
        } else startFade(fadeMs, false, light.sheet, sheetFor(next, form));
        return;
      }
      if (art !== null && outgoing?.tex === art && current && next === band) {
        // Back to the picture that is fading out: keep it, drop the one fading in. The layer
        // holds that picture already, so the second user that came with it is given back.
        stopFade();
        drop(current);
        current = outgoing;
        outgoing = undefined;
        current.sprite.alpha = 1;
        if (usersOf(art) > 1) release(art);
        form = nextForm;
        light.draw(sheetFor(band, form));
        app.render();
        return;
      }
      finishFade();
      drop(outgoing);
      outgoing = current;
      current = undefined;
      band = next;
      form = nextForm;
      if (art === null) {
        drop(outgoing);
        outgoing = undefined;
        band = undefined;
        light.draw(NO_SHEET);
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
        light.draw(sheetFor(band, form));
        app.render();
        return;
      }
      sprite.alpha = 0;
      startFade(fadeMs, true, light.sheet, sheetFor(band, form));
    },
    release(tex) {
      // Only the layer's own last user is protected: the second user of a picture on screen must
      // be able to let go, or that release is lost and the texture stays for ever (#76).
      if ((current?.tex === tex || outgoing?.tex === tex) && usersOf(tex) <= 1) return;
      release(tex);
    },
  };
}
