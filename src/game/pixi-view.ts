import type { Language } from "../i18n";
import type { Beat, IntroFrame } from "./intro-player";
import type { IntroPictures } from "./intro-session";
import type { SceneDisplay } from "./scene-display";
import type { SnowView } from "./snow";
import type { StoryViewState } from "./story-view";

/** The Pixi side as the game sees it. T is Pixi's Texture type; this file has no Pixi. */
export interface PixiView<T> {
  show(visible: boolean): void;
  want(id: string | undefined, lang: Language): void;
  /** loadDefault false: the intro asks for its own first backdrop, so default.svg is not loaded. */
  reset(loadDefault?: boolean): void;
  /** The pictures of the intro (#19): the backdrops, the five stills, the white and the move. */
  intro(lang: Language): IntroPictures<T>;
}

/** The drawing of one intro (src/render/intro-stage.ts). */
export interface IntroStageLike<T> {
  load(beat: Beat): Promise<T>;
  release(art: T): void;
  draw(frame: IntroFrame, still: (beat: Beat) => T | undefined): void;
  settle(): void;
  snow(): SnowView;
  end(): void;
}

export interface PixiViewDeps<T> {
  app: { stage: { visible: boolean }; render(): void };
  display: Pick<SceneDisplay<T>, "want" | "preload" | "reset">;
  /** Called once per intro: end() of a stage is final. */
  createIntroStage(): IntroStageLike<T>;
}

export function createPixiView<T>(deps: PixiViewDeps<T>): PixiView<T> {
  const { app, display } = deps;
  return {
    show(visible) {
      app.stage.visible = visible;
      app.render();
    },
    want: (id, lang) => void display.want(id, lang),
    reset: (loadDefault) => display.reset(loadDefault),
    intro: (lang) => {
      // One stage per intro: end() is final and takes its containers and listener with it.
      const stage = deps.createIntroStage();
      return {
        backdrop: (id, opts) => display.want(id, lang, opts),
        preload: (id) => display.preload(id, lang),
        loadStill: (beat) => stage.load(beat),
        releaseStill: (art) => stage.release(art),
        draw: (frame, still) => stage.draw(frame, still),
        settle: () => stage.settle(),
        snow: () => stage.snow(),
        end: () => stage.end(),
      };
    },
  };
}

/**
 * The backdrop for a story state. A blank state (a fresh attach, before the first step) asks for
 * nothing: the intro of a new game brings its own backdrop, and asking for the default picture
 * there would load default.svg for every new game.
 */
export function storyBackdrop<T>(
  pixi: Promise<Pick<PixiView<T>, "want">>,
  state: Pick<StoryViewState, "screen" | "scene">,
  lang: Language,
): void {
  if (state.screen.kind === "blank" && state.scene === undefined) return;
  void pixi.then((p) => p.want(state.scene, lang));
}
