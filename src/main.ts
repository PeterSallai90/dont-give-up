import "./ui/theme.css";
import "./ui/ui.css";
import { GameShell } from "./game/boot";
import { MinigameHandoff } from "./game/minigame-handoff";
import { createRegistry } from "./minigames/registry";
import { mountMinigameHost, type MinigameHostView } from "./ui/minigame-host";
import { SettingsMenu } from "./game/settings-menu";
import { SceneDisplay } from "./game/scene-display";
import { SCENE_FILES, SCENE_URLS } from "./render/scene-files";
import { t } from "./i18n";
import type { StringKey } from "./i18n";
import type { Language } from "./i18n";
import { StoryViewModel } from "./game/story-view";
import { loadStory, STORY_BUILD_IDS } from "./game/story-source";
import { applyLanguage, resolveLanguage } from "./i18n/document";
import { createLocalStorage } from "./platform/local-storage";
import { saveKey } from "./platform/save-key";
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

// Pixi loads after the first screen (ADR 0003). The story text is DOM (ADR 0004); until the scene
// art (#18) Pixi draws only the background.
interface PixiView {
  show(visible: boolean): void;
  want(id: string | undefined, lang: Language): void;
  reset(): void;
}
function afterFirstPaint(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") return resolve();
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}
let sceneAlt: StringKey = "scene.default.alt";
let pixi: Promise<PixiView> | undefined;
function loadPixi(): Promise<PixiView> {
  // Pixi and the first scene load after the first paint, so they are not in the same task as game
  // start and the first draw; the story text is DOM and does not wait for them.
  pixi ??= afterFirstPaint()
    .then(() => Promise.all([import("pixi.js"), import("./render/scene-layer")]))
    .then(async ([{ Application }, { createSceneLayer, warmUpRenderer }]) => {
      const app = new Application();
      await app.init({
        resizeTo: window,
        background: "#1b1430",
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
      const layer = createSceneLayer(app, SCENE_URLS);
      const display = new SceneDisplay({
        files: SCENE_FILES,
        load: (file) => layer.load(file),
        show: (art, fadeMs) => layer.show(art, fadeMs),
        release: (art) => layer.release(art),
        onShown: (key) => {
          sceneAlt = key;
          storyScreen?.setSceneAlt(t(key));
        },
        reducedMotion: () => layer.reducedMotion(),
      });
      return {
        show(visible: boolean) {
          app.stage.visible = visible;
          app.render();
        },
        want: (id, lang) => display.want(id, lang),
        reset: () => display.reset(),
      };
    });
  return pixi;
}
let storyLanguage: Language = language;

let startScreen: { destroy(): void } | undefined;
let storyScreen: ReturnType<typeof mountStoryScreen> | undefined;
let hostView: MinigameHostView | undefined;

// No minigame module is registered in M1: a trigger plays on with a silent "fair" (D26) unless the
// dev stub (preview builds only) is installed.
const registry = createRegistry();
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
  onChange: (state) => hostView?.update(state, storyView.state.busy),
});

const storyView: StoryViewModel = new StoryViewModel({
  onChange: (state) => {
    storyScreen?.update(state);
    const lang = storyLanguage;
    void loadPixi().then((p) => p.want(state.scene, lang));
    hostView?.update(handoff.state, state.busy);
  },
  onTrigger: handoff.onTrigger,
});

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
    startScreen = mountStartScreen(root, (mode) => shell.pick(mode));
    void loadPixi().then((p) => p.show(false));
    settings.update();
  },
  onGameReady: (flow, step) => {
    startScreen?.destroy();
    startScreen = undefined;
    storyScreen?.destroy();
    storyLanguage = flow.language;
    storyScreen = mountStoryScreen(root, storyView, () => settings.focusGear());
    storyScreen.setSceneAlt(t(sceneAlt));
    if (step === undefined) void loadPixi().then((p) => p.reset());
    hostView = mountMinigameHost(storyScreen.stage, handoff, {
      focusGear: () => settings.focusGear(),
      focusStory: () => storyScreen?.focusBox(),
    });
    storyView.attach(flow, step);
    void loadPixi().then((p) => p.show(true));
    settings.update();
  },
  onGameDropped: () => {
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
  onPanelOpen: () => handoff.setPaused(true),
  onPanelClose: () => handoff.setPaused(false),
  onChange: () => settings.update(),
});
const settings = mountSettings(root, menu);

void dev
  .then(() => shell.boot())
  .then(() => {
    void loadPixi();
    settings.update();
  });
