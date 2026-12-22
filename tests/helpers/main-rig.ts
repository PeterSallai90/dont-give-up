/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
// The wiring of src/main.ts (#19 review round 2, and addendum 2 for picture 5 that stays): the real
// SceneDisplay, createSceneLayer, createIntroStage, StoryViewModel, introFlow, startIntro and (when
// it exists) OpeningStill on the strict Pixi fake. The test file must mock "pixi.js" with
// ./strict-pixi. The PixiView and the story view's backdrop call come from src/game/pixi-view.ts,
// the module main.ts uses, so they cannot drift; the rest (playIntro, onGameReady, onGameDropped)
// mirrors main.ts: one OpeningStill per game with its own frame clock, handOver of the session
// goes to opening.take, introFlow gets the opening as its fourth argument, onGameDropped destroys
// the intro, then the still, before the story view detaches.
//
// OpeningStill is loaded by path: before it exists the rig runs the old wiring (no opening), so the
// older tests keep their meaning and the new ones fail on the missing behaviour.
import type { HopeBand } from "../../src/game/hope-band";
import { introFlow } from "../../src/game/intro-flow";
import { startIntro, type IntroSession } from "../../src/game/intro-session";
import { createPixiView, storyBackdrop } from "../../src/game/pixi-view";
import { SceneDisplay } from "../../src/game/scene-display";
import { StoryViewModel } from "../../src/game/story-view";
import { INTRO_URLS } from "../../src/render/intro-files";
import { createIntroStage } from "../../src/render/intro-stage";
import { createSceneLayer } from "../../src/render/scene-layer";
import { createFigureLayer } from "../../src/render/figure-layer";
import { FigureDisplay } from "../../src/game/figure-display";
import { FIGURE_BOXES } from "../../src/game/figure-placement";
import { SCENE_FILES, SCENE_URLS } from "../../src/render/scene-files";
import { mod } from "./intro-api";
import { deferred, line, step, type Deferred } from "./story-view-rig";
import { loadLog, makeApp, makeTexture, spritesOf } from "./strict-pixi";

/** Lets loads (one macrotask each) and the promise chains behind them run. */
export async function settle(hops = 12): Promise<void> {
  for (let i = 0; i < hops; i++) await new Promise((r) => setTimeout(r, 0));
}

const INTRO_TEXT = ["Line one.", "Line two.", "Line three.", "Line four.", "Line five."];
const CHOICES = [
  { index: 0, text: "Stay" },
  { index: 1, text: "Explore" },
];
/**
 * The first step of a fresh game: the five intro lines, one more cart line over cart_camp, then
 * the first choice (P0-1), as the real story does.
 */
export const introStep = () =>
  step(
    [
      line(INTRO_TEXT[0] as string, "cutscene: intro_crash"),
      ...INTRO_TEXT.slice(1),
      line("The story goes on.", "scene: cart_camp"),
    ],
    { choices: CHOICES },
  );
/** What the story gives after the answer to P0-1. */
export const answerStep = () => step(["The answer line."]);
/** What the story gives after the answer when the trio stands in the picture (#108). */
export const answerFigureStep = () =>
  step([
    { text: "The answer line.", tags: ["cast: mira lili dani"], vars: LOOK_WORN } as any,
    "The second answer line.",
  ]);
const LOOK_WORN = { warmth: 3, hope: 2, trust: 5 };

/** The figure display and layer of #108 on the strict Pixi fake. */
function makeFigures(first: "now" | "late" | "fail", app: any, clock: Clock, motion: boolean) {
  let mode = first;
  const layer = createFigureLayer(app);
  const gate: Deferred<void> = deferred();
  const log: { overlaps: string[]; alphas: number[] } = { overlaps: [], alphas: [] };
  const display = new FigureDisplay<any>({
    files: new Set(["mira", "lili", "dani", "dog"]) as any,
    load: (spec) => {
      if (mode === "fail") return Promise.reject(new Error("figure failed: " + spec.file));
      const box = FIGURE_BOXES[spec.file] as { w: number; h: number };
      const tex = makeTexture("fig/" + spec.file, box.w * 2, box.h * 2);
      return mode === "late" ? gate.promise.then(() => tex) : Promise.resolve(tex);
    },
    release: (art) => layer.release(art),
    draw: (list) => layer.draw(list),
    clock: {
      start: (f: (dt: number) => void) => {
        clock.tick = f;
        clock.starts++;
      },
      stop: () => (clock.tick = undefined),
    },
    nextTask: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    reducedMotion: () => !motion,
  });
  // The frame check: no frame has picture 5 and any figure above alpha 0 together.
  const render = app.render;
  app.render = () => {
    const all = spritesOf(app.stage).filter((x) => !x.destroyed && x.visible);
    const five = all.filter((x) => /beat_5\.svg/.test(x.url) && x.alpha > 0);
    const fig = all.filter((x) => x.url.startsWith("fig/") && x.alpha > 0);
    log.alphas.push(Math.max(0, ...fig.map((x) => x.alpha)));
    if (five.length > 0 && fig.length > 0) {
      log.overlaps.push(
        "picture 5 at " + five[0]?.alpha + " with " + fig.map((x) => x.url + "@" + x.alpha),
      );
    }
    render();
  };
  const api = {
    overlaps: log.overlaps,
    /** The highest figure alpha at each rendered frame. */
    alphas: log.alphas,
    arrive: () => gate.resolve(),
    /** From now on the files land at once, late or never. */
    setMode: (m: "now" | "late" | "fail") => {
      mode = m;
    },
    display,
    /** The figure sprites on the stage now (not destroyed, visible). */
    sprites: () =>
      spritesOf(app.stage).filter((x) => x.url.startsWith("fig/") && !x.destroyed && x.visible),
    /** Does a want that is not held show at once? A stuck hold would hide the figures for ever. */
    async probe(run: (ms: number) => Promise<void>): Promise<number> {
      display.want(
        "cabin",
        { cast: ["mira", "lili", "dani"], look: "mended" },
        Promise.resolve(true),
      );
      await run(1000);
      return spritesOf(app.stage).filter(
        (x) => x.url.startsWith("fig/") && !x.destroyed && x.visible && x.alpha === 1,
      ).length;
    },
  };
  return { display, api };
}

/** The step of a game restored at P0-1: no lines, two choices (what restoreChoice returns). */
export const restoredStep = () => step([], { choices: CHOICES });

type Clock = {
  kind: "intro" | "still" | "figures";
  tick: undefined | ((dt: number) => void);
  starts: number;
};
export type PicMethod =
  "backdrop" | "preload" | "loadStill" | "releaseStill" | "draw" | "settle" | "end";

export interface WiringOptions {
  /** False: reduced motion (the intro has no timer, the still joins and leaves with a cut). */
  motion?: boolean;
  /** When Pixi arrives: at once (default), when pixiArrives() is called, or never. */
  pixi?: "now" | "late" | "never";
  /** Every call of this picture method throws or rejects. */
  hostile?: { method: PicMethod; mode: "throw" | "reject" };
  /**
   * #108: draw the figures of the story over the backdrop with the real FigureDisplay and figure
   * layer, wired as main.ts wires them (hold while picture 5 is up, release when it is gone). The
   * answer to P0-1 then carries the cast tag of the trio. The files land at once (now), when
   * figuresArrive() is called (late) or never (fail).
   */
  figures?: "now" | "late" | "fail";
}

/** Control of the story flow of one game. */
export interface FlowControl {
  chosen: number[];
  /** The number of next() calls that resolved the answer or failed. */
  answerCalls: number;
  failChoose: number;
  failNext: number;
  answerGate: Deferred<void> | undefined;
}

/** Whether the OpeningStill of addendum 2 exists yet. */
export let hasOpening = false;
let OpeningStill: (new (deps: any) => any) | undefined;
try {
  const m = await mod<{ OpeningStill: new (deps: any) => any }>("src/game/opening-still.ts", [
    "OpeningStill",
  ]);
  OpeningStill = m.OpeningStill;
  hasOpening = true;
} catch {
  hasOpening = false;
}

export function makeWiring(opts: WiringOptions = {}) {
  const motion = opts.motion ?? true;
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
  // Counts the calls of layer.under (addendum 3); it does not exist before the change.
  let underCalls = 0;
  const realUnder = (layer as any).under as undefined | ((c: unknown) => boolean);
  if (typeof realUnder === "function")
    (layer as any).under = (c: unknown) => {
      underCalls++;
      return realUnder.call(layer, c);
    };
  const clocks: Clock[] = [];
  const newClock = (kind: Clock["kind"]): Clock => {
    const c: Clock = { kind, tick: undefined, starts: 0 };
    clocks.push(c);
    return c;
  };
  // #108: the real figure layer and display, on request (off by default, so every older test keeps
  // its meaning). The figure files are the test's: they land at once, late or never.
  const figs = opts.figures
    ? makeFigures(opts.figures, app, newClock("figures"), motion)
    : undefined;
  // The same module main.ts uses for the PixiView.
  const real = createPixiView<any>({
    app: app as any,
    display,
    ...(figs ? { figures: figs.display } : {}),
    createIntroStage: () => createIntroStage(app as any, layer),
  });
  const view: typeof real = opts.hostile
    ? {
        ...real,
        intro: (lang, band) => {
          const pictures: any = { ...real.intro(lang, band) };
          const { method, mode } = opts.hostile as NonNullable<WiringOptions["hostile"]>;
          pictures[method] = () => {
            if (mode === "throw") throw new Error(method + " failed");
            return Promise.reject(new Error(method + " failed"));
          };
          return pictures;
        },
      }
    : real;
  const gate: Deferred<void> = deferred();
  const pixi: Promise<typeof real> =
    opts.pixi === "never"
      ? new Promise(() => undefined)
      : opts.pixi === "late"
        ? gate.promise.then(() => view)
        : Promise.resolve(view);

  const time = { now: 1000 };
  const lang = "en" as const;
  const introStates: any[] = [];
  const openingStates: string[] = [];
  interface Game {
    opening: any;
    intro: IntroSession | undefined;
    ctl: FlowControl;
    openingClock: Clock;
  }
  let current: Game | undefined;
  // Mirrors the `opening` variable of main.ts: the still of the game that is on now.
  let openingRef: any;
  let storyScreen: any;

  const storyView = new StoryViewModel({
    onChange: (state: unknown) => {
      storyBackdrop(pixi, state as any, lang);
    },
    onTrigger: () => undefined,
    now: () => time.now,
  } as any);

  function playIntro(game: Game, lines: readonly string[], band: () => HopeBand): Promise<void> {
    // A late next() of a dropped game must not start an intro (main.ts: its still is not current).
    if (current !== game) return Promise.resolve();
    const screen = storyScreen;
    if (!screen) return Promise.resolve();
    const v = screen.beginIntro();
    const clock = newClock("intro");
    const session: IntroSession = startIntro<any>({
      lines,
      lang,
      motion,
      startPaused: false,
      now: () => time.now,
      pictures: pixi.then((p) => p.intro(lang, band())),
      clock: {
        start: (f: (dt: number) => void) => {
          clock.tick = f;
          clock.starts++;
        },
        stop: () => (clock.tick = undefined),
      },
      onChange: (state: unknown) => {
        introStates.push(state);
        v.update(state);
      },
      handOver: (h: unknown) => game.opening?.take(h),
    } as any);
    game.intro = session;
    void session.done.then(() => {
      if (game.intro === session) game.intro = undefined;
    });
    return session.done;
  }

  function makeFlow(ctl: FlowControl, restored: boolean) {
    let nexts = restored ? 1 : 0;
    return {
      /** A new game starts at hope 2, which is the low band (#76). */
      get band(): HopeBand {
        return "low";
      },
      get scene() {
        return nexts > 0 ? "cart_camp" : undefined;
      },
      // The real flow reads and writes the save first: the intro starts some tasks later.
      next: async () => {
        if (++nexts === 1) {
          await settle(3);
          return introStep();
        }
        ctl.answerCalls++;
        if (ctl.answerGate) await ctl.answerGate.promise;
        if (ctl.failNext > 0) {
          ctl.failNext--;
          throw new Error("next failed");
        }
        return opts.figures ? answerFigureStep() : answerStep();
      },
      choose: async (index: number) => {
        if (ctl.failChoose > 0) {
          ctl.failChoose--;
          throw new Error("save failed");
        }
        ctl.chosen.push(index);
      },
      accept: () => Promise.resolve(undefined),
    } as any;
  }

  /** onGameReady of main.ts. */
  function ready(restored: boolean) {
    const ctl: FlowControl = {
      chosen: [],
      answerCalls: 0,
      failChoose: 0,
      failNext: 0,
      answerGate: undefined,
    };
    // main.ts: opening?.destroy() runs before the new still is made.
    openingRef?.destroy();
    introStates.length = 0;
    openingStates.length = 0;
    const openingClock = newClock("still");
    const game: Game = { opening: undefined, intro: undefined, ctl, openingClock };
    current = game;
    const flow = makeFlow(ctl, restored);
    storyScreen = {
      beginIntro: () => ({ update: () => undefined }),
      setOpening: (s: string) => openingStates.push(s),
    };
    if (OpeningStill) {
      const still: any = new OpeningStill({
        pictures: () => pixi.then((p) => p.intro(lang, flow.band)),
        clock: {
          start: (f: (dt: number) => void) => {
            openingClock.tick = f;
            openingClock.starts++;
          },
          stop: () => (openingClock.tick = undefined),
        },
        motion: () => motion,
        onChange: (s: string) => {
          // main.ts forwards to the screen only while the still is the current one.
          if (openingRef !== still) return;
          openingStates.push(s);
          // #108: the figures wait while picture 5 is open or shown.
          if (s !== "off") void pixi.then((p: any) => p.holdFigures?.(true));
        },
        // #108: picture 5 is gone, whichever way it went; the figures may join.
        onGone: () => {
          if (openingRef === still) void pixi.then((p: any) => p.holdFigures?.(false));
        },
      });
      game.opening = still;
      openingRef = still;
    }
    const resumed = restored ? restoredStep() : undefined;
    if (!restored) void pixi.then((p) => p.reset(false));
    const wrapped = (introFlow as any)(
      flow,
      resumed,
      (l: readonly string[]) => playIntro(game, l, () => flow.band),
      game.opening,
    );
    storyView.attach(wrapped, resumed);
    void pixi.then((p) => p.show(true));
    return game;
  }

  /** One frame of dt ms of game time: the clocks, then the Pixi ticker, then one timer hop. */
  async function step(dt: number) {
    time.now += dt;
    for (const c of [...clocks]) c.tick?.(dt);
    try {
      app.frame(dt);
    } catch {
      // A throwing render is recorded in app.renderErrors; the tests assert on that.
    }
    await settle(1);
  }
  /** A hitch: the clocks count clockMs while the Pixi ticker only gets tickerMs. */
  async function hitch(clockMs: number, tickerMs = 16) {
    time.now += clockMs;
    for (const c of [...clocks]) c.tick?.(clockMs);
    try {
      app.frame(tickerMs);
    } catch {
      // recorded in app.renderErrors
    }
    await settle(1);
  }
  async function run(ms: number, dt = 200) {
    for (let left = ms; left > 0; left -= dt) await step(Math.min(dt, left));
    await settle(6);
  }

  const api = {
    app,
    storyView,
    get intro() {
      return current?.intro;
    },
    get game() {
      return current as Game;
    },
    /** onGameReady for a fresh game. */
    startGame: () => ready(false),
    /** onGameReady for a game restored at P0-1 (no intro). */
    startRestored: () => ready(true),
    /** GameShell.newGame: onGameDropped (intro, then the still, then the view), then onStart. */
    dropGame() {
      const game = current;
      game?.intro?.destroy();
      if (game) game.intro = undefined;
      game?.opening?.destroy();
      openingRef = undefined;
      storyView.detach();
      storyScreen = undefined;
      void pixi.then((p) => p.show(false));
    },
    /** Late Pixi: the application is ready now. */
    pixiArrives: () => gate.resolve(),
    holdAnswer(): Deferred<void> {
      const d: Deferred<void> = deferred();
      (current as Game).ctl.answerGate = d;
      return d;
    },
    run,
    step,
    hitch,
    underCalls: () => underCalls,
    /** Runs until pred holds (false when maxMs of game time passed first). */
    async until(pred: () => boolean, maxMs = 60000, dt = 200): Promise<boolean> {
      for (let t = 0; t < maxMs; t += dt) {
        if (pred()) return true;
        await step(dt);
      }
      return pred();
    },
    /** Plays the intro until the beat (its line visible), no input. */
    toBeat: (n: number) =>
      (async () => {
        const last = () => introStates[introStates.length - 1];
        const at = () => last()?.beat === n && last()?.phase === "beat";
        for (let t = 0; t < 60000 && !at(); t += 200) await step(200);
        return at();
      })(),
    /** Continues the story until the choice P0-1 is on screen. */
    async toChoice(): Promise<boolean> {
      for (let i = 0; i < 120; i++) {
        const kind = storyView.state.screen.kind;
        if (kind === "choice") return true;
        for (let k = 0; k < 3; k++) await step(100);
        await settle(2);
        if (storyView.state.screen.kind === "line") storyView.continue();
      }
      return storyView.state.screen.kind === "choice";
    },
    /** The player picks an option of P0-1; resolves when the promises behind it settled. */
    async answer(index = 0) {
      storyView.pick(index);
      await settle(4);
    },
    /** The text on screen, or "" . */
    text(): string {
      const s: any = storyView.state.screen;
      return typeof s.text === "string" ? s.text : "";
    },
    introStates,
    openingStates,
    lastIntro: () => introStates[introStates.length - 1],
    /** The intro has started and is over (played, skipped or dropped). */
    introOver: () => introStates.length > 0 && current?.intro === undefined,
    /** Frame clocks that are running right now (the intro's and the still's own). */
    runningClocks: () => clocks.filter((c) => c.tick !== undefined).length,
    /** How many times the still's own clock was started in all. */
    openingClockStarts: () =>
      clocks.filter((c) => c.kind === "still").reduce((n, c) => n + c.starts, 0),
    /** Every file requested from the loader since mark (a position in loadLog). */
    loadedSince: (mark: number) => loadLog.slice(mark),
    mark: () => loadLog.length,
    sprites: () => spritesOf(app.stage),
    resizeListeners: () => app.listenerCount("resize"),
    /** #108: the figures (only with the figures option). */
    figures: figs?.api,
  };

  return api;
}
