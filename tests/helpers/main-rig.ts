/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
// The wiring of src/main.ts (#19 review round 2), with the real SceneDisplay, createSceneLayer,
// createIntroStage, StoryViewModel, introFlow and startIntro on the strict Pixi fake. The test file
// must mock "pixi.js" with ./strict-pixi. Keep this in step with main.ts: the lines that matter are
// the PixiView in loadPixi(), the story view's onChange, playIntro, onGameReady and onGameDropped.
// A fix that lives only in main.ts cannot be tested here: it has to be extracted (see the report).
import { introFlow } from "../../src/game/intro-flow";
import { startIntro, type IntroSession } from "../../src/game/intro-session";
import { SceneDisplay } from "../../src/game/scene-display";
import { StoryViewModel } from "../../src/game/story-view";
import { INTRO_URLS } from "../../src/render/intro-files";
import { createIntroStage } from "../../src/render/intro-stage";
import { createSceneLayer } from "../../src/render/scene-layer";
import { SCENE_FILES, SCENE_URLS } from "../../src/render/scene-files";
import { line, step } from "./story-view-rig";
import { loadLog, makeApp, spritesOf } from "./strict-pixi";

/** Lets loads (one macrotask each) and the promise chains behind them run. */
export async function settle(hops = 12): Promise<void> {
  for (let i = 0; i < hops; i++) await new Promise((r) => setTimeout(r, 0));
}

const INTRO_TEXT = ["Line one.", "Line two.", "Line three.", "Line four.", "Line five."];
/** The first step of a fresh game: the five intro lines, then one more. */
export const introStep = () =>
  step([
    line(INTRO_TEXT[0] as string, "cutscene: intro_crash"),
    ...INTRO_TEXT.slice(1),
    "The story goes on.",
  ]);

export function makeWiring() {
  const app = makeApp();
  const layer = createSceneLayer(app, new Map([...SCENE_URLS, ...INTRO_URLS]));
  const display = new SceneDisplay<any>({
    files: SCENE_FILES,
    load: (file) => layer.load(file),
    show: (art, fadeMs) => layer.show(art, fadeMs),
    release: (art) => layer.release(art),
    onShown: () => undefined,
    reducedMotion: () => layer.reducedMotion(),
  });
  // Mirrors the PixiView of loadPixi() in main.ts.
  const view = {
    show(visible: boolean) {
      app.stage.visible = visible;
      app.render();
    },
    want: (id: string | undefined, lang: "en" | "hu") => void display.want(id, lang),
    reset: (loadDefault?: boolean) => display.reset(loadDefault),
    intro: (lang: "en" | "hu") => {
      const stage = createIntroStage(app, layer);
      return {
        backdrop: (id: string, opts?: any) => display.want(id, lang, opts),
        preload: (id: string) => display.preload(id, lang),
        loadStill: (beat: any) => stage.load(beat),
        releaseStill: (art: any) => stage.release(art),
        draw: (frame: any, still: any) => stage.draw(frame, still),
        settle: () => stage.settle(),
        end: () => stage.end(),
      };
    },
  };
  const pixi = Promise.resolve(view);

  const clock = { tick: undefined as undefined | ((dt: number) => void) };
  const time = { now: 1000 };
  let intro: IntroSession | undefined;
  let storyScreen: any;
  const storyLanguage = "en" as const;

  const storyView = new StoryViewModel({
    onChange: (state: { scene: string | undefined }) => {
      void pixi.then((p) => p.want(state.scene, storyLanguage));
    },
    onTrigger: () => undefined,
  } as any);

  function playIntro(lines: readonly string[]): Promise<void> {
    const screen = storyScreen;
    if (!screen) return Promise.resolve();
    const v = screen.beginIntro();
    const session: IntroSession = startIntro<any>({
      lines,
      lang: storyLanguage,
      motion: true,
      startPaused: false,
      now: () => time.now,
      pictures: pixi.then((p) => p.intro(storyLanguage)),
      clock: {
        start: (f) => (clock.tick = f),
        stop: () => (clock.tick = undefined),
      },
      onChange: (state: unknown) => v.update(state),
    });
    intro = session;
    void session.done.then(() => {
      if (intro === session) intro = undefined;
    });
    return session.done;
  }

  const flow = () =>
    ({
      scene: undefined,
      // The real flow reads and writes the save first: the intro starts some tasks later.
      next: async () => {
        await settle(3);
        return introStep();
      },
      choose: () => Promise.resolve(undefined),
      accept: () => Promise.resolve(undefined),
    }) as any;

  return {
    app,
    get intro() {
      return intro;
    },
    /** onGameReady of main.ts for a fresh game. */
    startGame() {
      storyScreen = { beginIntro: () => ({ update: () => undefined }) };
      void pixi.then((p) => p.reset(false));
      storyView.attach(introFlow(flow(), undefined, playIntro), undefined);
      void pixi.then((p) => p.show(true));
    },
    /** GameShell.newGame: onGameDropped, then onStart. */
    dropGame() {
      intro?.destroy();
      intro = undefined;
      storyView.detach();
      storyScreen = undefined;
      void pixi.then((p) => p.show(false));
      void pixi.then((p) => p.show(false));
    },
    /** Frame clock and Pixi ticker for ms of game time, in steps; loads land on the way. */
    async run(ms: number, dt = 100) {
      for (let left = ms; left > 0; left -= dt) {
        time.now += dt;
        clock.tick?.(dt);
        try {
          app.frame(dt);
        } catch {
          // A throwing render is recorded in app.renderErrors; the tests assert on that.
        }
        await settle(1);
      }
      await settle();
    },
    /** Every file requested from the loader since mark (a position in loadLog). */
    loadedSince: (mark: number) => loadLog.slice(mark),
    mark: () => loadLog.length,
    sprites: () => spritesOf(app.stage),
  };
}
