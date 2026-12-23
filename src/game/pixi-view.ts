import type { Language } from "../i18n";
import type { ShownCast } from "./cast-look";
import type { FigureDisplay } from "./figure-display";
import type { HopeBand } from "./hope-band";
import type { Beat, IntroFrame } from "./intro-player";
import type { IntroPictures } from "./intro-session";
import type { SceneDisplay } from "./scene-display";
import type { SceneResults } from "./scene-results";
import type { SnowView } from "./snow";
import type { StoryViewState } from "./story-view";

/** The Pixi side as the game sees it. T is Pixi's Texture type; this file has no Pixi. */
export interface PixiView<T> {
  show(visible: boolean): void;
  /**
   * The scene picture, the figures of its cast over it (#107) and the world light of the hope
   * band over both (#76). The results are the minigame results the picture shows (#89).
   */
  want(
    id: string | undefined,
    lang: Language,
    figures?: ShownCast,
    band?: HopeBand,
    results?: SceneResults,
  ): void;
  /** A round is on screen: the figures hide, and come back when it is off. */
  coverFigures(on: boolean): void;
  /** Picture 5 is up: the figures load but wait; released, they join with the fade (#108). */
  holdFigures(on: boolean): void;
  /** A saved cast is coming: the next picture and its figures are cuts, once (#108). */
  restored(): void;
  /** loadDefault false: the intro asks for its own first backdrop, so default.svg is not loaded. */
  reset(loadDefault?: boolean): void;
  /** The pictures of the intro (#19): the backdrops, the five stills, the white and the move. */
  intro(lang: Language, band?: HopeBand): IntroPictures<T>;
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
  display: Pick<SceneDisplay<T>, "want" | "preload" | "reset" | "showsOwn" | "keepPrevious">;
  /** The figure layer's display; without it the view draws no figures. */
  figures?: Pick<FigureDisplay<T>, "want" | "cover" | "reset"> &
    Partial<Pick<FigureDisplay<T>, "hold">>;
  /** Called once per intro: end() of a stage is final. */
  createIntroStage(): IntroStageLike<T>;
}

export function createPixiView<T>(deps: PixiViewDeps<T>): PixiView<T> {
  const { app, display, figures } = deps;
  let cut = false;
  return {
    show(visible) {
      if (!visible) figures?.reset();
      app.stage.visible = visible;
      app.render();
    },
    want: (id, lang, shown, band, results) => {
      // The story keeps its last picture alive; the intro does not (it brings its own backdrops).
      display.keepPrevious(true);
      // A restored game shows its first picture and family at once, no fade (#108).
      const now = cut;
      cut = false;
      const opts = {
        ...(now ? { fadeMs: 0 } : {}),
        ...(band ? { band } : {}),
        ...(results ? { results } : {}),
      };
      void (now || band || results ? display.want(id, lang, opts) : display.want(id, lang));
      figures?.want(id, shown, display.showsOwn(id, lang), now);
    },
    coverFigures: (on) => figures?.cover(on),
    holdFigures: (on) => figures?.hold?.(on),
    restored: () => {
      cut = true;
    },
    reset: (loadDefault) => {
      cut = false;
      figures?.reset();
      display.reset(loadDefault);
    },
    intro: (lang, band) => {
      display.keepPrevious(false);
      // One stage per intro: end() is final and takes its containers and listener with it.
      const stage = deps.createIntroStage();
      return {
        backdrop: (id, opts) => display.want(id, lang, band ? { ...opts, band } : opts),
        preload: (id) => (band ? display.preload(id, lang, band) : display.preload(id, lang)),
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
  state: Pick<StoryViewState, "screen" | "scene" | "figures" | "band"> & {
    /** As StoryViewState.results, which scene-results.ts has checked; typed loosely here. */
    readonly results?: { readonly patch?: string } | undefined;
  },
  lang: Language,
): void {
  if (state.screen.kind === "blank" && state.scene === undefined) return;
  void pixi.then((p) => {
    const { scene, figures, band } = state;
    const results = state.results as SceneResults | undefined;
    if (results) p.want(scene, lang, figures, band, results);
    else if (band) p.want(scene, lang, figures, band);
    else p.want(scene, lang, figures);
  });
}
