import "./ui/theme.css";
import "./ui/ui.css";
import { GameShell } from "./game/boot";
import { MinigameHandoff } from "./game/minigame-handoff";
import { lazyModule } from "./minigames/lazy";
import { createRegistry } from "./minigames/registry";
import { mountMinigameHost, type MinigameHostView } from "./ui/minigame-host";
import { SettingsMenu } from "./game/settings-menu";
import { introFlow } from "./game/intro-flow";
import { startIntro, type IntroSession } from "./game/intro-session";
import { OpeningStill } from "./game/opening-still";
import { castAltKey } from "./game/cast-alt";
import { SceneDisplay } from "./game/scene-display";
import { roundCover } from "./game/round-cover";
import { createPixiView, storyBackdrop, type PixiView } from "./game/pixi-view";
import type { HopeBand } from "./game/hope-band";
import { INTRO_URLS } from "./render/intro-files";
import { SCENE_FILES, SCENE_URLS } from "./render/scene-files";
import { FIGURE_FILES } from "./render/figure-files";
import type { Texture } from "pixi.js";
import { t, type Language, type StringKey } from "./i18n";
import { StoryViewModel } from "./game/story-view";
import { loadStory, STORY_BUILD_IDS } from "./game/story-source";
import { applyLanguage, resolveLanguage } from "./i18n/document";
import { PreferenceStore } from "./game/preferences";
import { createLocalStorage } from "./platform/local-storage";
import { prefsKey } from "./platform/prefs-key";
import { saveKey } from "./platform/save-key";
import { onHidden, watchAway } from "./platform/visibility";
import { createFrameClock } from "./ui/frame-clock";
import { createResultGate } from "./ui/result-gate";
import { mountStoryScreen } from "./ui/story-screen";
import { mountSettings } from "./ui/settings-panel";
import { mountStartScreen } from "./ui/start-screen";

const root = document.getElementById("ui-root");
if (!root) throw new Error("#ui-root is missing");

let language = resolveLanguage(
  new URLSearchParams(location.search).get("lang"),
  navigator.languages,
);
applyLanguage(language, document);

function afterFirstPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") return resolve();
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}
let sceneAlt: StringKey = "scene.default.alt";
/** The sentence about who is drawn, from what the figure display reports (#108). */
let castAlt: StringKey | undefined;
const castAltText = (): string | undefined => (castAlt === undefined ? undefined : t(castAlt));
// Pixi loads after the first screen (ADR 0003). The story text is DOM (ADR 0004); Pixi draws the
// background and the scene picture under it.
let pixi: Promise<PixiView<Texture>> | undefined;
function loadPixi(): Promise<PixiView<Texture>> {
  // Pixi and the first scene load after the first paint, so they are not in the same task as game
  // start and the first draw; the story text is DOM and does not wait for them.
  pixi ??= afterFirstPaint()
    .then(() =>
      Promise.all([
        import("pixi.js"),
        import("./render/scene-layer"),
        import("./render/intro-stage"),
        import("./render/figure-layer"),
        import("./render/figure-raster"),
        import("./game/figure-display"),
      ]),
    )
    .then(async (modules) => {
      const [{ Application }, { createSceneLayer, warmUpRenderer }, { createIntroStage }] = modules;
      const [, , , { createFigureLayer }, { createFigureRaster }, { FigureDisplay }] = modules;
      const app = new Application();
      await app.init({
        resizeTo: window,
        background: "#1d222b",
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
        autoStart: false,
      });
      document.body.insertBefore(app.canvas, root);
      // The first program link runs in its own task, not in app.init and not in the first fade.
      await new Promise<void>((resolve) => {
        if (typeof requestIdleCallback === "function")
          requestIdleCallback(() => resolve(), { timeout: 500 });
        else setTimeout(resolve, 0);
      });
      warmUpRenderer(app.renderer);
      const layer = createSceneLayer(app, new Map([...SCENE_URLS, ...INTRO_URLS]));
      const display = new SceneDisplay({
        files: SCENE_FILES,
        load: (file, variant) => layer.load(file, variant),
        show: (...args) => layer.show(...args),
        release: (art) => layer.release(art),
        onShown: (key) => {
          sceneAlt = key;
          storyScreen?.setSceneAlt(t(key));
        },
        reducedMotion: () => layer.reducedMotion(),
      });
      // The figures sit right over the scene picture (stage index 1), under the intro.
      const figureLayer = createFigureLayer(app);
      const raster = createFigureRaster(app);
      const figures = new FigureDisplay<Texture>({
        files: FIGURE_FILES,
        load: (spec) => raster.load(spec),
        release: (art) => figureLayer.release(art),
        draw: (list) => figureLayer.draw(list),
        clock: createFrameClock(),
        nextTask: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
        reducedMotion: () => layer.reducedMotion(),
        onShown: (specs) => {
          castAlt = castAltKey(specs.map((s) => s.file));
          storyScreen?.setCastAlt(castAltText());
        },
      });
      return createPixiView<Texture>({
        app,
        display,
        figures,
        createIntroStage: () => createIntroStage(app, layer),
      });
    });
  return pixi;
}
let storyLanguage: Language = language;

let startScreen: { showArt(): void; destroy(): void } | undefined;
/** The running intro of a fresh game (#19), if any. */
let intro: IntroSession | undefined;
/** Its view, so the settings panel can hand the focus back to Pause/Resume (#100). */
let introView: { focusControl(): boolean } | undefined;
/** The owner of picture 5 of this game until P0-1 is answered (D44); one per game. */
let opening: OpeningStill<Texture> | undefined;
let storyScreen: ReturnType<typeof mountStoryScreen> | undefined;
let hostView: MinigameHostView | undefined;

// A round is its own chunk, loaded when it starts (#21). An id without a module plays on with a
// silent "fair" (D26) unless the dev stub (preview builds only) is installed.
const registry = createRegistry();
registry.register(
  "fire",
  lazyModule(() => import("./minigames/fire").then((m) => m.fireModule)),
);
registry.register(
  "patch",
  lazyModule(() => import("./minigames/patch").then((m) => m.patchModule)),
);
const dev: Promise<void> = __DEV_STUB__
  ? import("./dev").then((m) => m.installDevTools(location.search, registry))
  : Promise.resolve();

const handoff = new MinigameHandoff({
  registry,
  modeSource: { getMode: () => shell.modeSource.getMode() },
  host: () => {
    if (!hostView) throw new Error("the minigame host is not mounted");
    return hostView.element;
  },
  onChange: (state) => {
    hostView?.update(state, storyView.state.busy);
    updateCover();
  },
});

// Retry and Continue take input a moment after the result (#21).
const resultGate = createResultGate({
  now: () => performance.now(),
  later: (fn, ms) => {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
  target: window,
});
// A hidden page and a window without the focus pause a round, like the settings panel (#21).
watchAway({
  onHidden: (on) => handoff.setPauseSource("hidden", on),
  onBlur: (on) => handoff.setPauseSource("blur", on),
});

/** Whether a round covers the figures now (#107 AC 7); only a change goes to the figure layer. */
let figuresCovered = false;
function updateCover(): void {
  const next = roundCover(figuresCovered, handoff.state.hostVisible, storyView.state.screen.kind);
  if (next === figuresCovered) return;
  figuresCovered = next;
  void loadPixi().then((p) => p.coverFigures(next));
}

const storyView: StoryViewModel = new StoryViewModel({
  onChange: (state) => {
    storyScreen?.update(state);
    const lang = storyLanguage;
    storyBackdrop(loadPixi(), state, lang);
    hostView?.update(handoff.state, state.busy);
    updateCover();
  },
  onTrigger: handoff.onTrigger,
});

const motionAllowed = (): boolean =>
  typeof matchMedia !== "function" || !matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Plays the intro of a fresh game over the story screen; resolves when it is over or dropped. A
 * late next() of a dropped game finds its own still no longer current and plays nothing.
 */
async function playIntro(
  still: OpeningStill<Texture>,
  lines: readonly string[],
  band: () => HopeBand,
): Promise<void> {
  // The stored switch has settled before the intro starts (ADR 0008 point 3), so no snow shows
  // and then goes. The read is capped, so this never holds the intro back for long.
  await prefsReady;
  const screen = storyScreen;
  if (!screen || opening !== still) return;
  const lang = storyLanguage;
  const view = screen.beginIntro({
    advance: (repeat) => session.advance(repeat),
    togglePause: () => session.togglePause(),
    skip: () => session.skip(),
  });
  const motion = motionAllowed();
  const session: IntroSession = startIntro<Texture>({
    lines,
    lang,
    motion,
    startPaused: document.hidden || menu.view !== "closed",
    now: () => performance.now(),
    pictures: loadPixi().then((p) => p.intro(lang, band())),
    clock: createFrameClock(),
    effects: prefs.effects,
    snowRand: Math.random,
    onChange: (state) => view.update(state),
    handOver: (h) => still.take(h),
  });
  introView = view;
  intro = session;
  void session.done.then(() => {
    if (intro === session) {
      intro = undefined;
      introView = undefined;
    }
  });
  return session.done;
}

// Device preferences (ADR 0008): read once at start, long before a player can start a game.
const prefs = new PreferenceStore({ storage: createLocalStorage(), key: prefsKey(document.URL) });
const prefsReady: Promise<void> = prefs.load();

const shell: GameShell = new GameShell({
  storage: createLocalStorage(),
  key: saveKey(document.URL),
  buildIds: STORY_BUILD_IDS,
  loadStory,
  language: () => language,
  applyLanguage: (lang) => {
    language = lang;
    applyLanguage(lang, document);
  },
  onStart: () => {
    startScreen?.destroy();
    const screen = mountStartScreen(root, (mode) => shell.pick(mode), __APP_VERSION__);
    startScreen = screen;
    // The picture waits for Pixi and an idle moment, so a tap on a card never queues behind it.
    const joinArt = (): void => {
      const show = (): void => {
        if (startScreen === screen) screen.showArt();
      };
      if (typeof requestIdleCallback === "function") requestIdleCallback(show, { timeout: 1000 });
      else setTimeout(show, 0);
    };
    loadPixi().then((p) => {
      p.show(false);
      joinArt();
    }, joinArt);
    settings.update();
  },
  onGameReady: (flow, step) => {
    startScreen?.destroy();
    startScreen = undefined;
    storyScreen?.destroy();
    storyLanguage = flow.language;
    storyScreen = mountStoryScreen(root, storyView, () => settings.focusGear(), FIGURE_FILES);
    storyScreen.setSceneAlt(t(sceneAlt));
    storyScreen.setCastAlt(castAltText());
    const screen = storyScreen;
    const lang = flow.language;
    opening?.destroy();
    const still = new OpeningStill<Texture>({
      pictures: () => loadPixi().then((p) => p.intro(lang, flow.band)),
      clock: createFrameClock(),
      motion: motionAllowed,
      onChange: (state) => {
        if (opening !== still) return;
        screen.setOpening(state);
        // The figures wait while picture 5 is open or shown (#108).
        if (state !== "off") void loadPixi().then((p) => p.holdFigures(true));
      },
      // Picture 5 is gone for good, on every way out of it. A late call of a dropped still must not
      // release the hold of the next game, so only the current still counts.
      onGone: () => {
        if (opening === still) void loadPixi().then((p) => p.holdFigures(false));
      },
    });
    opening = still;
    // A fresh game starts with the intro, which loads its own backdrop; the story wants after it.
    if (step === undefined) void loadPixi().then((p) => p.reset(false));
    hostView = mountMinigameHost(
      storyScreen.stage,
      handoff,
      {
        focusGear: () => settings.focusGear(),
        focusStory: () => storyScreen?.focusBox(),
      },
      resultGate,
    );
    // A saved cast shows at once, with no fade (#108); a new game and P0-1 have none.
    if (flow.held.cast.length > 0) void loadPixi().then((p) => p.restored());
    storyView.attach(
      introFlow(flow, step, (lines) => playIntro(still, lines, () => flow.band), still),
      step,
    );
    void loadPixi().then((p) => p.show(true));
    settings.update();
  },
  onGameDropped: () => {
    intro?.destroy();
    intro = undefined;
    introView = undefined;
    opening?.destroy();
    opening = undefined;
    storyView.detach();
    hostView?.destroy();
    hostView = undefined;
    storyScreen?.destroy();
    storyScreen = undefined;
    void loadPixi().then((p) => p.show(false));
  },
});

const menu = new SettingsMenu({
  shell,
  onPanelOpen: () => {
    handoff.setPaused(true);
    intro?.interrupt();
  },
  onPanelClose: () => {
    handoff.setPaused(false);
    // The change applies when the panel closes (#100): Off removes the snow, On shows it on Resume.
    intro?.setEffects(prefs.effects);
  },
  onChange: () => settings.update(),
  effects: {
    current: () => prefs.effects,
    set: (on) => void prefs.setEffects(on),
    reduced: () => !motionAllowed(),
  },
});
const settings = mountSettings(
  root,
  menu,
  () => introView?.focusControl() ?? false,
  __APP_VERSION__,
);

onHidden(() => intro?.interrupt());

void dev
  .then(() => shell.boot())
  .then(() => {
    void loadPixi();
    settings.update();
  });
