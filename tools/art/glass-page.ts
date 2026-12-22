// The page of tools/art/glass-contrast.ts, built with Vite into a temp folder (never part of the
// game build): the real story screen (mountStoryScreen, with the figure files, so it sets
// data-glass itself) over the real Pixi picture and figures, wired as src/main.ts does it. It
// shows one screen of the story walk at a time. No story text or option text lives here.
import "../../src/ui/theme.css";
import "../../src/ui/ui.css";
import { Application, type Texture } from "pixi.js";
import { setLanguage, type Language } from "../../src/i18n";
import type { CastId } from "../../src/game/cast-tag";
import { isCastId } from "../../src/game/cast-tag";
import type { Look } from "../../src/game/character-look";
import { FigureDisplay, type DrawnFigure } from "../../src/game/figure-display";
import { figurePlan } from "../../src/game/figure-plan";
import { createPixiView, type PixiView } from "../../src/game/pixi-view";
import { SceneDisplay } from "../../src/game/scene-display";
import type { StoryScreen } from "../../src/game/story-view";
import { FIGURE_FILES } from "../../src/render/figure-files";
import { createFigureLayer } from "../../src/render/figure-layer";
import { createFigureRaster } from "../../src/render/figure-raster";
import { SCENE_FILES, SCENE_URLS } from "../../src/render/scene-files";
import { createSceneLayer, warmUpRenderer } from "../../src/render/scene-layer";
import { createFrameClock } from "../../src/ui/frame-clock";
import { mountStoryScreen } from "../../src/ui/story-screen";
import { letterContrast, type LetterResult, type Pixels } from "./letter-contrast";

/** A screen to show: the walk screen with the cast to use. */
export interface GlassScreen {
  lang: Language;
  scene: string;
  cast: string;
  text: string;
  options?: string[];
}

export interface GlassShown {
  /** x, y, width, height of the story box, css px. */
  box: [number, number, number, number];
  /** The story screen marked the box (data-glass). */
  glass: boolean;
}

type Rgb = [number, number, number];

/** The computed colours of one focused button: its ring, the ring's dark edge, text and fill. */
export interface ButtonColours {
  ring: Rgb;
  edge: Rgb;
  text: Rgb;
  fill: Rgb;
}

type Rects = { x: number; y: number; w: number; h: number }[];

const root = document.getElementById("ui-root") as HTMLElement;
let ui: ReturnType<typeof mountStoryScreen> | undefined;
let current: Language | undefined;
let seq = 0;

function mount(lang: Language): void {
  ui?.destroy();
  root.replaceChildren();
  setLanguage(lang);
  document.documentElement.lang = lang;
  const vm = { continue() {}, pick() {}, closeCard() {} };
  ui = mountStoryScreen(root, vm, () => undefined, FIGURE_FILES);
  current = lang;
}

const q = (sel: string): HTMLElement => root.querySelector<HTMLElement>(sel) as HTMLElement;
const round = (n: number): number => Math.round(n * 100) / 100;
const cast = (s: GlassScreen): CastId[] => s.cast.split(" ").filter(isCastId);
const frame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));

function read(): GlassShown {
  const box = q(".story-screen__box");
  const r = box.getBoundingClientRect();
  return {
    box: [round(r.x), round(r.y), round(r.width), round(r.height)],
    glass: box.hasAttribute("data-glass"),
  };
}

function show(s: GlassScreen, look: Look = "worn"): GlassShown {
  if (current !== s.lang || !ui) mount(s.lang);
  const screen: StoryScreen = s.options
    ? { kind: "choice", text: s.text, options: s.options.map((text, index) => ({ index, text })) }
    : { kind: "line", text: s.text };
  ui?.update({
    screen,
    busy: false,
    scene: s.scene,
    figures: { cast: cast(s), look },
    // "gear" with a screen that does nothing: no focus is taken, so no ring is on the picture.
    focus: "gear",
    seq: ++seq,
  });
  return read();
}

// ---- the picture ----

let drawn: readonly DrawnFigure<Texture>[] = [];
let picture: ReturnType<typeof createPicture> | undefined;

async function createPicture(): Promise<{
  view: PixiView<Texture>;
  display: SceneDisplay<Texture>;
}> {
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
  const layer = createSceneLayer(app, SCENE_URLS);
  const display = new SceneDisplay({
    files: SCENE_FILES,
    load: (file) => layer.load(file),
    show: (art, fadeMs) => layer.show(art, fadeMs),
    release: (art) => layer.release(art),
    onShown: () => undefined,
    reducedMotion: () => layer.reducedMotion(),
  });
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
    createIntroStage: () => {
      throw new Error("the gate page has no intro");
    },
  });
  view.show(true);
  return { view, display };
}

const planKey = (list: readonly { file: string; look: string; place: object }[]): string =>
  list.map((s) => s.file + s.look + JSON.stringify(s.place)).join(";");

/** The world lights the page can show: today's one; #76 adds its lights here. */
const SHOWN_LIGHTS = ["today"];

/** An opaque computed colour; anything else cannot be judged. */
function rgb(css: string): Rgb {
  const [r, g, b, alpha] = css.match(/[\d.]+/gu)?.map(Number) ?? [];
  if (!css.startsWith("rgb") || b === undefined || (alpha ?? 1) !== 1)
    throw new Error("not an opaque colour: " + css);
  return [r as number, g as number, b];
}

/** The colours of every button of the screens, as drawn with the keyboard focus on it. */
async function buttonColours(screens: GlassScreen[]): Promise<ButtonColours[]> {
  await probeStyle("*, *::before, *::after { transition: none !important; }");
  const out: ButtonColours[] = [];
  for (const s of screens) {
    show(s);
    await frame();
    // A line has Continue, a menu has its options; the others are in the box but hidden.
    const buttons = [
      ...root.querySelectorAll<HTMLButtonElement>(".story-screen__box button"),
    ].filter((b) => b.checkVisibility({ visibilityProperty: true }));
    if (buttons.length === 0) throw new Error("no button on the screen: " + s.scene);
    for (const button of buttons) {
      button.focus();
      const style = getComputedStyle(button);
      if (!button.matches(":focus-visible") || style.outlineStyle === "none")
        throw new Error("no focus ring on the button: " + s.scene);
      out.push({
        ring: rgb(style.outlineColor),
        edge: rgb(/rgba?\([^)]*\)/u.exec(style.boxShadow)?.[0] ?? style.boxShadow),
        text: rgb(style.color),
        fill: rgb(style.backgroundColor),
      });
      button.blur();
    }
  }
  await probeStyle("");
  return out;
}

/** The number of shadows of the letter edge on the screen now. */
function edgeLayers(): number {
  const shadow = getComputedStyle(q(".story-screen__line")).textShadow;
  return shadow.match(/rgba?\(/gu)?.length ?? 0;
}

/** Shows the screen and waits until its picture and every planned figure are drawn. */
async function showWithPicture(s: GlassScreen, look: Look, light = "today"): Promise<GlassShown> {
  if (!SHOWN_LIGHTS.includes(light)) throw new Error("the page cannot show the light " + light);
  show(s, look);
  const p = await (picture ??= createPicture());
  p.view.want(s.scene, s.lang, { cast: cast(s), look });
  if (!(await p.display.showsOwn(s.scene, s.lang))) throw new Error("no picture for " + s.scene);
  const want = planKey(figurePlan(s.scene, { cast: cast(s), look }, FIGURE_FILES));
  const done = (): boolean =>
    planKey(drawn.map((d) => d.spec)) === want && drawn.every((d) => d.alpha === 1);
  const end = performance.now() + 15000;
  while (!done()) {
    if (performance.now() > end) throw new Error("the figures did not show: " + s.scene);
    await frame();
  }
  await frame();
  await frame();
  return read();
}

// ---- the letters ----

/** The boxes of the text lines of the story line. */
function lineRects(): Rects {
  const range = document.createRange();
  range.selectNodeContents(q(".story-screen__line"));
  return [...range.getClientRects()]
    .filter((r) => r.width > 0)
    .map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
}

/** Puts the probe style in place and waits until it has been drawn. */
async function probeStyle(css: string): Promise<void> {
  let s = document.getElementById("probe");
  if (!s) {
    s = document.createElement("style");
    s.id = "probe";
    document.head.append(s);
  }
  s.textContent = css;
  await frame();
  await frame();
}

async function load(png: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = "data:image/png;base64," + png;
  await img.decode();
  return img;
}

/** Both screenshots cut to the part around the line, and measured (letter-contrast.ts). */
async function contrast(mask: string, shot: string, rects: Rects): Promise<LetterResult> {
  const dpr = window.devicePixelRatio;
  const images = [await load(mask), await load(shot)] as const;
  const x0 = Math.max(0, Math.floor((Math.min(...rects.map((r) => r.x)) - 8) * dpr));
  const y0 = Math.max(0, Math.floor((Math.min(...rects.map((r) => r.y)) - 8) * dpr));
  const x1 = Math.ceil((Math.max(...rects.map((r) => r.x + r.w)) + 8) * dpr);
  const y1 = Math.ceil((Math.max(...rects.map((r) => r.y + r.h)) + 8) * dpr);
  const [m, s] = images.map((img): Pixels => {
    const w = Math.min(img.naturalWidth, x1) - x0;
    const h = Math.min(img.naturalHeight, y1) - y0;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    if (!g) throw new Error("no 2d context");
    g.drawImage(img, -x0, -y0);
    return { w, h, data: g.getImageData(0, 0, w, h).data };
  }) as [Pixels, Pixels];
  const colour = getComputedStyle(q(".story-screen__line")).color.match(/\d+/gu) ?? [];
  const local = rects.map((r) => ({ ...r, x: r.x - x0 / dpr, y: r.y - y0 / dpr }));
  return letterContrast({
    mask: m,
    shot: s,
    dpr,
    letter: [Number(colour[0]), Number(colour[1]), Number(colour[2])],
    rects: local,
  });
}

/** The width of a fixed text in the body font: another font gives another number. */
function probe(): number {
  if (!ui) mount("en");
  const span = document.createElement("span");
  span.className = "story-screen__line";
  span.style.cssText = "position:absolute;white-space:nowrap;left:0;top:0";
  span.textContent = "Probe: the quick brown fox jumps over the lazy dog 0123456789 WMwmil";
  root.append(span);
  const w = span.getBoundingClientRect().width;
  span.remove();
  return round(w);
}

// ---- the paint time (glass-paint.ts) ----

export interface PaintRecord {
  /** requestAnimationFrame timestamps, and the window of the line changes. */
  stamps: number[];
  start: number;
  end: number;
  /** The longest long task (50 ms or more) during the line changes; 0 when there was none. */
  longestTaskMs: number;
  /** data-glass after each change. */
  glass: boolean[];
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/**
 * Shows the screens one after another, one every gapMs, over the picture as it is, and records the
 * frames and the long tasks. The first screen given is the one before the first change.
 */
async function paint(screens: GlassScreen[], gapMs: number): Promise<PaintRecord> {
  const [before, ...changes] = screens as [GlassScreen, ...GlassScreen[]];
  show(before);
  await sleep(gapMs);
  const stamps: number[] = [];
  let on = true;
  const tick = (t: number): void => {
    stamps.push(t);
    if (on) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const tasks: PerformanceEntry[] = [];
  const observer = new PerformanceObserver((l) => tasks.push(...l.getEntries()));
  observer.observe({ type: "longtask" });
  await sleep(100);
  const start = performance.now();
  const glass: boolean[] = [];
  for (const s of changes) {
    glass.push(show(s).glass);
    await sleep(gapMs);
  }
  const end = performance.now();
  await sleep(100);
  on = false;
  tasks.push(...observer.takeRecords());
  observer.disconnect();
  const during = tasks.filter((t) => t.startTime + t.duration >= start && t.startTime <= end);
  const longestTaskMs = Math.max(0, ...during.map((t) => t.duration));
  return { stamps, start, end, longestTaskMs, glass };
}

let resized: Promise<GlassShown> | undefined;

const glassPage = {
  /** The box and the mark of every screen (no picture needed). */
  boxes: (screens: GlassScreen[]): GlassShown[] => screens.map((s) => show(s)),
  show: showWithPicture,
  lineRects,
  probeStyle,
  contrast,
  probe,
  buttonColours,
  edgeLayers,
  paint,
  /** Call before the window is resized; then resizedState() says what two frames after showed. */
  watchResize(): void {
    resized = new Promise((done) => {
      window.addEventListener(
        "resize",
        () => requestAnimationFrame(() => requestAnimationFrame(() => done(read()))),
        { once: true },
      );
    });
  },
  resizedState: (): Promise<GlassShown> | undefined => resized,
};

export type GlassPage = typeof glassPage;

(window as unknown as { glassPage: GlassPage }).glassPage = glassPage;
