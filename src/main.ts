import "./ui/theme.css";
import "./ui/ui.css";
import { GameShell } from "./game/boot";
import { MinigameHandoff } from "./game/minigame-handoff";
import { createRegistry } from "./minigames/registry";
import { mountMinigameHost, type MinigameHostView } from "./ui/minigame-host";
import { SettingsMenu } from "./game/settings-menu";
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
interface Placeholder {
  show(visible: boolean): void;
}
let pixi: Promise<Placeholder> | undefined;
function loadPixi(): Promise<Placeholder> {
  pixi ??= import("pixi.js").then(async ({ Application }) => {
    const app = new Application();
    await app.init({ resizeTo: window, background: "#1b1430", antialias: true });
    document.body.insertBefore(app.canvas, root);
    return {
      show(visible: boolean) {
        app.stage.visible = visible;
      },
    };
  });
  return pixi;
}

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
    storyScreen = mountStoryScreen(root, storyView, () => settings.focusGear());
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
