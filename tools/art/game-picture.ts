// The game's own picture for the tool pages (glass-page.ts, light-page.ts): the Pixi scene layer
// with the world light, the displays, the figures and the intro stage, wired as src/main.ts does
// it, and the real story screen. A tool draws nothing of the picture itself (#76 AC 20). Page
// code, built with Vite into a temp folder; never part of the game build.
import "../../src/ui/theme.css";
import "../../src/ui/ui.css";
import { Application, type Texture } from "pixi.js";
import { setLanguage, type Language } from "../../src/i18n";
import { isCastId, type CastId } from "../../src/game/cast-tag";
import type { Look } from "../../src/game/character-look";
import { FigureDisplay, type DrawnFigure } from "../../src/game/figure-display";
import { figurePlan } from "../../src/game/figure-plan";
import type { HopeBand } from "../../src/game/hope-band";
import type { SceneResults } from "../../src/game/scene-results";
import { createPixiView, type PixiView } from "../../src/game/pixi-view";
import { SceneDisplay } from "../../src/game/scene-display";
import type { StoryScreen } from "../../src/game/story-view";
import { FIGURE_FILES } from "../../src/render/figure-files";
import { createFigureLayer } from "../../src/render/figure-layer";
import { createFigureRaster } from "../../src/render/figure-raster";
import { INTRO_URLS } from "../../src/render/intro-files";
import { createIntroStage } from "../../src/render/intro-stage";
import { SCENE_FILES, SCENE_URLS } from "../../src/render/scene-files";
import { createSceneLayer, warmUpRenderer } from "../../src/render/scene-layer";
import { createFrameClock } from "../../src/ui/frame-clock";
import { mountStoryScreen } from "../../src/ui/story-screen";

/** A screen to show: the walk screen with the cast to use. */
export interface GlassScreen {
  lang: Language;
  scene: string;
  cast: string;
  text: string;
  options?: string[];
}

export const root = document.getElementById("ui-root") as HTMLElement;
let ui: ReturnType<typeof mountStoryScreen> | undefined;
let current: Language | undefined;
let seq = 0;

export const q = (sel: string): HTMLElement => root.querySelector<HTMLElement>(sel) as HTMLElement;
export const castOf = (s: GlassScreen): CastId[] => s.cast.split(" ").filter(isCastId);
export const frame = (): Promise<void> =>
  new Promise((done) => requestAnimationFrame(() => done()));

export const mounted = (): boolean => ui !== undefined;

export function mount(lang: Language): void {
  ui?.destroy();
  root.replaceChildren();
  setLanguage(lang);
  document.documentElement.lang = lang;
  const vm = { continue() {}, pick() {}, closeCard() {} };
  ui = mountStoryScreen(root, vm, () => undefined, FIGURE_FILES);
  current = lang;
}

/** Shows the screen in the real story screen (no picture). */
export function showStory(s: GlassScreen, look: Look = "worn"): void {
  if (current !== s.lang || !ui) mount(s.lang);
  const screen: StoryScreen = s.options
    ? { kind: "choice", text: s.text, options: s.options.map((text, index) => ({ index, text })) }
    : { kind: "line", text: s.text };
  ui?.update({
    screen,
    busy: false,
    scene: s.scene,
    figures: { cast: castOf(s), look },
    // "gear" with a screen that does nothing: no focus is taken, so no ring is on the picture.
    focus: "gear",
    seq: ++seq,
  });
}

interface Picture {
  view: PixiView<Texture>;
  display: SceneDisplay<Texture>;
  drawn(): readonly DrawnFigure<Texture>[];
}

async function createPicture(): Promise<Picture> {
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
  warmUpRenderer(app.renderer);
  const layer = createSceneLayer(app, new Map([...SCENE_URLS, ...INTRO_URLS]));
  const display = new SceneDisplay({
    files: SCENE_FILES,
    load: (file, variant) => layer.load(file, variant),
    show: (...args) => layer.show(...args),
    release: (art) => layer.release(art),
    onShown: () => undefined,
    reducedMotion: () => layer.reducedMotion(),
  });
  let drawn: readonly DrawnFigure<Texture>[] = [];
  const figureLayer = createFigureLayer(app);
  const raster = createFigureRaster(app);
  const figures = new FigureDisplay<Texture>({
    files: FIGURE_FILES,
    load: (spec) => raster.load(spec),
    release: (art) => figureLayer.release(art),
    draw: (list) => {
      drawn = list;
      figureLayer.draw(list);
    },
    clock: createFrameClock(),
    nextTask: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
    reducedMotion: () => layer.reducedMotion(),
  });
  const view = createPixiView<Texture>({
    app,
    display,
    figures,
    createIntroStage: () => createIntroStage(app, layer),
  });
  view.show(true);
  return { view, display, drawn: () => drawn };
}

let picture: Promise<Picture> | undefined;
const thePicture = (): Promise<Picture> => (picture ??= createPicture());

const planKey = (list: readonly { file: string; look: string; place: object }[]): string =>
  list.map((s) => s.file + s.look + JSON.stringify(s.place)).join(";");

/**
 * Puts the screen's picture (with the minigame results, if any), the light of the band and the
 * figures on the canvas, and waits until all of it is drawn. Open the page with reduced motion, so
 * every change is a cut.
 */
export async function showPicture(
  s: GlassScreen,
  look: Look,
  band: HopeBand,
  results?: SceneResults,
): Promise<void> {
  const p = await thePicture();
  p.view.want(s.scene, s.lang, { cast: castOf(s), look }, band, results);
  await p.display.want(s.scene, s.lang, { band, results });
  // The default picture is nobody's own, so it never has figures.
  if (s.scene !== "default" && !(await p.display.showsOwn(s.scene, s.lang)))
    throw new Error("no picture for " + s.scene);
  const cast = s.scene === "default" ? [] : castOf(s);
  const want = planKey(figurePlan(s.scene, { cast, look }, FIGURE_FILES));
  const done = (): boolean =>
    planKey(p.drawn().map((d) => d.spec)) === want && p.drawn().every((d) => d.alpha === 1);
  const end = performance.now() + 15000;
  while (!done()) {
    if (performance.now() > end) throw new Error("the figures did not show: " + s.scene);
    await frame();
  }
  await frame();
  await frame();
}

/** One intro picture at rest over its backdrop, as the intro stage draws it. */
export async function showIntro(
  lang: Language,
  beat: 1 | 2 | 3 | 4 | 5,
  band: HopeBand,
): Promise<void> {
  const p = await thePicture();
  const pictures = p.view.intro(lang, band);
  // The last beat is over the cart, the others over the road (src/game/intro-session.ts).
  await pictures.backdrop(beat === 5 ? "cart_camp" : "wood_road", { fadeMs: 0 });
  const still = await pictures.loadStill(beat);
  const rest = { beat, t: Number.POSITIVE_INFINITY };
  pictures.draw(
    {
      beat,
      stills: [{ beat, alpha: 1 }],
      white: 0,
      motion: { from: rest, to: rest, mix: 0 },
    },
    () => still,
  );
  await frame();
  await frame();
}
