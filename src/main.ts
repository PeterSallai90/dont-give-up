import "./ui/theme.css";
import "./ui/ui.css";
import { GameShell } from "./game/boot";
import { SettingsMenu } from "./game/settings-menu";
import { StoryViewModel, type StoryViewState } from "./game/story-view";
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
let storyScreen: { update(state: StoryViewState): void; destroy(): void } | undefined;

// onTrigger is not passed: the default silentFair plays every trigger as "fair" (D26). #61 passes
// its own handler here.
const storyView: StoryViewModel = new StoryViewModel({
  onChange: (state) => storyScreen?.update(state),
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
    storyScreen = mountStoryScreen(root, storyView);
    storyView.attach(flow, step);
    void loadPixi().then((p) => p.show(true));
    settings.update();
  },
  onGameDropped: () => {
    storyView.detach();
    storyScreen?.destroy();
    storyScreen = undefined;
    void loadPixi().then((p) => p.show(false));
  },
});

const menu = new SettingsMenu({ shell, onChange: () => settings.update() });
const settings = mountSettings(root, menu);

void shell.boot().then(() => {
  void loadPixi();
  settings.update();
});
