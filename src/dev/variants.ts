// The variants page (#132 step 1): the real story box, the real pictures and figures, four
// switches and the numbers. Preview builds only (variants.html, see tools/build-flags.ts). The box
// markup and its css are the game's own; variants.css holds the only rules that differ.
import "../ui/theme.css";
import "../ui/ui.css";
import "./variants.css";
import "./variants-panel.css";
import type { Texture } from "pixi.js";
import { FIGURE_FILES } from "../render/figure-files";
import { SCENE_FILES, SCENE_URLS } from "../render/scene-files";
import { FOCAL_BOXES } from "../game/figure-rules";
import { figurePlan, type FigureSpec } from "../game/figure-plan";
import { isCastId } from "../game/cast-tag";
import { coverFit } from "../game/scene-fit";
import { SceneDisplay } from "../game/scene-display";
import { createPixiView, type PixiView } from "../game/pixi-view";
import { createFrameClock } from "../ui/frame-clock";
import { mountStoryScreen } from "../ui/story-screen";
import type { StoryViewState } from "../game/story-view";
import { applyLanguage } from "../i18n/document";
import { detectLanguage, t, type StringKey } from "../i18n";
import { label, mixName, type LabelName } from "./variants-labels";
import { el } from "../ui/dom";
import { layoutChoices } from "../ui/choice-layout";
import data from "./variants-data.json";
import {
  AIM,
  BACKGROUNDS,
  BUNDLES,
  GLASS_FROM,
  GLASS_OVERRIDES,
  SCENE_IDS,
  bundleOf,
  checkAims,
  clearShare,
  codeOf,
  contrastOnWhite,
  coveredShare,
  edgeTextContrast,
  faceBoxes,
  faceVerdict,
  formatHash,
  headBoxes,
  isSideways,
  meetsTextContrast,
  needsWayBack,
  onStoryBox,
  parseHash,
  pickSample,
  placeControls,
  sampleOf,
  screensOf,
  stats,
  TEXT_CONTRAST_MIN,
  visibleShare,
  wantsGlass,
  type AimInput,
  type AimResult,
  type Block,
  type LabState,
  type Lang,
  type Rect,
  type SceneId,
  type Sample,
  type Stats,
  type Variant,
  type VariantsData,
} from "./variants-model";

const lab = data as unknown as VariantsData;
const root = document.getElementById("ui-root");
if (!root) throw new Error("#ui-root is missing");
// No transitions on this page: with reduced motion the game's 0.01 ms transitions still show the
// old value for a frame, so a number read right after a switch would belong to the last state.
root.classList.add("lab-still");

// ---- state and address -------------------------------------------------------------------------

const hash = location.hash;
let state: LabState = parseHash(hash);
if (!/(^|[#&])lang=/u.test(hash)) state = { ...state, lang: detectLanguage(navigator.languages) };
let seq = 0;
let hidden = false;
let open = false;
/** The tool hid the buttons for a picture on purpose: no hint, no way back. */
let quiet = false;

function applyAttributes(): void {
  const d = document.documentElement.dataset;
  d["box"] = state.variant.box;
  d["button"] = state.variant.button;
  d["bg"] = String(state.variant.bg);
  d["choices"] = state.variant.choices;
  d["faces"] = state.variant.faces;
}

// ---- the story box -----------------------------------------------------------------------------

type StoryScreen = ReturnType<typeof mountStoryScreen>;

/** One mounted story box: the page shows one, the measuring runs in a hidden second one. */
interface BoxView {
  screen: StoryScreen;
  part<T extends HTMLElement>(cls: string): T;
  /** Puts one story screen into the box and settles the side-by-side choices. */
  render(sample: Sample, lang: Lang): void;
  rect(): Rect;
}

function makeBox(host: HTMLElement): BoxView {
  const screen = mountStoryScreen(
    host,
    { continue: () => undefined, pick: () => undefined, closeCard: () => undefined },
    () => undefined,
  );
  const part = <T extends HTMLElement>(cls: string): T => {
    const node = host.querySelector<T>(".story-screen__" + cls);
    if (!node) throw new Error("no ." + cls);
    return node;
  };
  return {
    screen,
    part,
    render(sample, lang) {
      const choice = sample.choices.length > 0;
      const view: StoryViewState = {
        screen: choice
          ? {
              kind: "choice",
              text: sample.text,
              options: sample.choices.map((text, index) => ({ index, text })),
            }
          : { kind: "line", text: sample.text },
        busy: false,
        scene: sample.scene,
        figures: { cast: sample.cast, look: "worn" },
        // "gear" with a screen that does nothing: no focus is taken, so no ring shows on the picture.
        focus: "gear",
        seq: ++seq,
      };
      screen.update(view);
      part("continue").textContent = t("story.continue", lang);
      layoutChoices(part("choices"));
    },
    rect() {
      const r = part("box").getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
  };
}

const live = makeBox(root);
const render = live.render;
const boxRect = live.rect;

/** The text alternative of the picture: the key of the picture shown, in the page's language. */
let altKey: StringKey = "scene.default.alt";

// ---- the picture and the figures ---------------------------------------------------------------

let pixi: PixiView<Texture> | undefined;
let pixiFailed = false;

async function startPixi(): Promise<void> {
  try {
    const [{ Application }, { createSceneLayer, warmUpRenderer }, figureLayerModule] =
      await Promise.all([
        import("pixi.js"),
        import("../render/scene-layer"),
        import("../render/figure-layer"),
      ]);
    const [{ createFigureRaster }, { FigureDisplay }] = await Promise.all([
      import("../render/figure-raster"),
      import("../game/figure-display"),
    ]);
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
      onShown: (key) => {
        altKey = key;
        live.screen.setSceneAlt(t(key, state.lang));
      },
      reducedMotion: () => layer.reducedMotion(),
    });
    const figureLayer = figureLayerModule.createFigureLayer(app);
    const raster = createFigureRaster(app);
    const figures = new FigureDisplay<Texture>({
      files: FIGURE_FILES,
      load: (spec) => raster.load(spec),
      release: (art) => figureLayer.release(art),
      draw: (list) => figureLayer.draw(list),
      clock: createFrameClock(),
      nextTask: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
      reducedMotion: () => layer.reducedMotion(),
    });
    pixi = createPixiView<Texture>({
      app,
      display,
      figures,
      createIntroStage: () => {
        throw new Error("the variants page has no intro");
      },
    });
    pixi.show(true);
    showPicture();
  } catch (e) {
    pixiFailed = true;
    console.error("the picture could not start", e);
  }
}

function showPicture(): void {
  const s = current();
  pixi?.want(s.scene, state.lang, { cast: s.cast, look: "worn" });
}

// ---- the numbers -------------------------------------------------------------------------------

const current = (): Sample => pickSample(lab, state.scene, state.lang);

/** A face or a focal box in board px as a rectangle on this screen. */
function onScreen(b: Rect): Rect {
  const f = coverFit(window.innerWidth, window.innerHeight);
  return { x: f.x + b.x * f.scale, y: f.y + b.y * f.scale, w: b.w * f.scale, h: b.h * f.scale };
}

function facesOf(sample: Sample, box: Rect): Record<"mira" | "lili" | "dani", number> {
  const out = { mira: 0, lili: 0, dani: 0 };
  for (const h of headBoxes(lab, sample))
    if (h.who === "mira" || h.who === "lili" || h.who === "dani")
      out[h.who] = coveredShare(onScreen(h.box), box);
  return out;
}

/**
 * The share of the focal object (by name) that you can see: the part that is on the screen (the
 * picture is cropped to fill the window) and not under the box.
 */
function focalShare(scene: string, what: RegExp, box: Rect): number {
  const f = FOCAL_BOXES[scene]?.find((b) => what.test(b.what));
  const win = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
  return f ? visibleShare(onScreen(f), win, box) : 1;
}

export interface LangNumbers {
  input: AimInput;
  aims: AimResult;
  /** The box height of the median, the 90th percentile and the longest line, in px. */
  lines: Stats;
  /** Smallest gap between the end of a line's text and Continue, beside it (px), 0 if none. */
  textGap: number;
  /** The largest height difference between the buttons of one menu (px); 0 is even. */
  uneven: number;
}

/** What one language measures; the Hungarian longest line is added afterwards (numbersOf). */
interface LangRaw {
  input: Omit<AimInput, "huLongestBox">;
  lines: Stats;
  textGap: number;
  uneven: number;
}

/** The boxes of the text lines of a node (one per line), in window px. */
function textRects(node: HTMLElement): Rect[] {
  const range = document.createRange();
  range.selectNodeContents(node);
  return [...range.getClientRects()]
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
}

/** The right edge of the text of a node, as its last line box. */
function textRight(node: HTMLElement): { right: number; top: number; bottom: number } {
  const range = document.createRange();
  range.selectNodeContents(node);
  let right = 0;
  let top = Infinity;
  let bottom = 0;
  for (const r of range.getClientRects()) {
    right = Math.max(right, r.right);
    top = Math.min(top, r.top);
    bottom = Math.max(bottom, r.bottom);
  }
  return { right, top, bottom };
}

/**
 * The measuring box: a second story box that nobody sees (it has the id of the first, so that
 * every rule of the game's css reaches it, and lives in its own element). The box on show is never
 * touched while the numbers are measured.
 */
let measuring: BoxView | undefined;
let measureHost: HTMLElement | undefined;

function measurer(lang: Lang): BoxView {
  if (!measuring) {
    const host = el("div", "lab-measure lab-still");
    host.id = "ui-root";
    host.setAttribute("aria-hidden", "true");
    host.inert = true;
    document.body.append(host);
    measureHost = host;
    measuring = makeBox(host);
  }
  if (measureHost) measureHost.lang = lang;
  return measuring;
}

const later = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Every story line of one language through the real box, at this window size. It works in slices
 * of about 12 ms and lets the page breathe in between; it stops (undefined) when the window or the
 * switches change meanwhile.
 */
async function measureLang(lang: Lang, stale: () => boolean): Promise<LangRaw | undefined> {
  const view = measurer(lang);
  const lines: number[] = [];
  const menu: Record<number, number> = {};
  let minText = Infinity;
  const target = { w: Infinity, h: Infinity };
  let textGap = Infinity;
  let uneven = 0;
  let sliceStart = performance.now();
  for (const s of screensOf(lab, lang)) {
    if (performance.now() - sliceStart > 12) {
      await later();
      if (stale()) return undefined;
      sliceStart = performance.now();
    }
    view.render(sampleOf(s), lang);
    const h = view.rect().h;
    const cont = view.part("continue");
    if (!s.options && !cont.hidden) {
      // Beside the text: the gap from the end of the last text line to the button.
      const text = textRight(view.part("line"));
      const b = cont.getBoundingClientRect();
      if (b.left > text.right && text.top < b.bottom && text.bottom > b.top)
        textGap = Math.min(textGap, b.left - text.right);
    }
    if (s.options) {
      const heights = [...view.part("choices").querySelectorAll("button")].map(
        (b) => b.getBoundingClientRect().height,
      );
      uneven = Math.max(uneven, Math.max(...heights) - Math.min(...heights));
    }
    if (s.options) menu[s.options.length] = Math.max(menu[s.options.length] ?? 0, h);
    else lines.push(h);
    for (const c of ["line", "continue"]) {
      const node = view.part(c);
      if (!node.hidden) minText = Math.min(minText, parseFloat(getComputedStyle(node).fontSize));
    }
    for (const b of view.part("box").querySelectorAll<HTMLElement>("button")) {
      if (b.hidden || b.closest("[hidden]")) continue;
      const r = b.getBoundingClientRect();
      minText = Math.min(minText, parseFloat(getComputedStyle(b).fontSize));
      target.w = Math.min(target.w, r.width);
      target.h = Math.min(target.h, r.height);
    }
  }
  const arrival = pickSample(lab, "arrival", lang);
  view.render(arrival, lang);
  const arrivalBox = view.rect();
  const faces = facesOf(arrival, arrivalBox);
  view.render(pickSample(lab, "menu2", lang), lang);
  const hole = focalShare("cabin", /hole/u, view.rect());
  view.render(pickSample(lab, "loft", lang), lang);
  const book = focalShare("cabin_loft", /guest book/u, view.rect());
  const st = stats(lines);
  return {
    input: {
      screen: { w: window.innerWidth, h: window.innerHeight },
      boxWidth: arrivalBox.w,
      medianBox: st.median,
      longestBox: st.max,
      menu2Box: menu[2] ?? 0,
      menu5Box: menu[5] ?? 0,
      faces,
      minTextPx: minText,
      minTargetPx: target,
      focal: { hole_under_menu2: hole, guest_book_loft: book },
    },
    lines: st,
    textGap: Number.isFinite(textGap) ? textGap : 0,
    uneven,
  };
}

function numbersOf(raw: LangRaw, huLongestBox: number): LangNumbers {
  const input: AimInput = { ...raw.input, huLongestBox };
  return {
    input,
    aims: checkAims(input),
    lines: raw.lines,
    textGap: raw.textGap,
    uneven: raw.uneven,
  };
}

export interface Report {
  window: { w: number; h: number };
  code: string;
  variant: Variant;
  /** edge: the story text against the dark edge next to the letters (bundle E only). */
  contrast: { text: number; frame: number; ok: boolean; edge?: number };
  en: LangNumbers;
  hu: LangNumbers;
}

// The numbers depend on the window size, the language and the box, button and choice switches;
// the background does not move a single line, so B, C and D share one measurement.
const done = new Map<string, LangRaw>();
const queue = new Map<string, Promise<LangRaw | undefined>>();
let chain: Promise<unknown> = Promise.resolve();

const keyOf = (lang: Lang): string => {
  const v = state.variant;
  return [window.innerWidth, window.innerHeight, v.box, v.button, v.choices, lang].join("|");
};

/** One language at the current size and switches: from the cache, or measured in turn. */
function rawOf(lang: Lang): Promise<LangRaw | undefined> {
  const key = keyOf(lang);
  const known = done.get(key);
  if (known) return Promise.resolve(known);
  let job = queue.get(key);
  if (!job) {
    // One measurement at a time: they share the hidden box.
    job = chain.then(async () => {
      if (keyOf(lang) !== key) return undefined;
      const raw = await measureLang(lang, () => keyOf(lang) !== key);
      if (raw) done.set(key, raw);
      return raw;
    });
    queue.set(key, job);
    chain = job.catch(() => undefined);
    void job.then(
      () => queue.delete(key),
      () => queue.delete(key),
    );
  }
  return job;
}

function combine(hu: LangRaw, en: LangRaw): Report {
  const bg = state.variant.bg;
  const huMax = hu.lines.max;
  return {
    window: { w: window.innerWidth, h: window.innerHeight },
    code: codeOf(state.variant),
    variant: state.variant,
    contrast: {
      text: contrastOnWhite(bg, "text"),
      frame: contrastOnWhite(bg, "frame"),
      ok:
        meetsTextContrast(bg) &&
        (state.variant.faces !== "glass" || edgeTextContrast() >= TEXT_CONTRAST_MIN),
      ...(state.variant.faces === "glass" ? { edge: edgeTextContrast() } : {}),
    },
    en: numbersOf(en, huMax),
    hu: numbersOf(hu, huMax),
  };
}

/** The numbers of the current combination if they are measured already; no work, no waiting. */
function cachedReport(): Report | undefined {
  const hu = done.get(keyOf("hu"));
  const en = done.get(keyOf("en"));
  return hu && en ? combine(hu, en) : undefined;
}

/** The numbers of the current combination at this window size; the tool reads them. */
async function report(): Promise<Report> {
  for (let attempt = 0; attempt < 20; attempt++) {
    await rawOf("hu");
    await rawOf("en");
    const now = cachedReport();
    if (now) return now;
  }
  throw new Error("the numbers kept changing under the measuring");
}

// ---- see-through where the box covers a face (bundle E) ----------------------------------------

/** The files the game would draw: the figure files that have head boxes (as headBoxes plans). */
const FILES = new Set(Object.keys(lab.heads).filter(isCastId));

function planOf(sample: Sample): FigureSpec[] {
  return figurePlan(sample.scene, { cast: sample.cast, look: "worn" }, FILES);
}

export interface GlassNow {
  /** The faces switch is on and the box is see-through in this scene, at this size. */
  on: boolean;
  /** A row of GLASS_OVERRIDES decided, not the rule. */
  byHand: boolean;
  sideways: boolean;
  /** Each face the box touches: the share covered, and the share behind clear glass (info). */
  faces: { who: string; covered: number; clear: number }[];
}

let glassNow: GlassNow = { on: false, byHand: false, sideways: false, faces: [] };

/**
 * Decides once per settled state, after the choices are laid out and before the next paint, from
 * the real box rectangle and the planned faces: a calm change (the attribute is written only when
 * it differs). The hidden measuring box is never touched; the glass moves no line, so the cache
 * key of the numbers stays right.
 */
function updateGlass(): void {
  const s = current();
  const node = live.part("box");
  const view = { w: window.innerWidth, h: window.innerHeight };
  const kind = s.choices.length > 0 ? "menu" : "line";
  const box = boxRect();
  const figures = planOf(s);
  const glassOn = state.variant.faces === "glass";
  const on = glassOn && wantsGlass({ scene: s.scene, figures, kind, view, box });
  const row = Object.hasOwn(GLASS_OVERRIDES, s.scene)
    ? GLASS_OVERRIDES[s.scene]?.[kind]
    : undefined;
  const blocked: Rect[] = [
    ...textRects(live.part("line")),
    ...[...node.querySelectorAll<HTMLElement>("button")]
      .filter((b) => !b.hidden && !b.closest("[hidden]"))
      .map((b) => {
        const r = b.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      }),
  ];
  glassNow = {
    on,
    byHand: glassOn && (row === "glass" || row === "solid"),
    sideways: isSideways(view),
    faces: faceBoxes(planOf(s)).flatMap(({ who, box: b }) => {
      const face = onScreen(b);
      const covered = coveredShare(face, box);
      return covered > 0 ? [{ who, covered, clear: clearShare(face, box, blocked) }] : [];
    }),
  };
  if (!glassOn) node.removeAttribute("data-glass");
  else if (node.getAttribute("data-glass") !== (on ? "glass" : "solid"))
    node.setAttribute("data-glass", on ? "glass" : "solid");
}

// ---- the panel ---------------------------------------------------------------------------------

const strip = el("div", "lab-strip");
const bundleButton = el("button", "ui-button lab-button");
const sceneButton = el("button", "ui-button lab-button");
const moreButton = el("button", "ui-button lab-button");
const showButton = el("button", "ui-button lab-button lab-show", "≡");
const panel = el("div", "lab-panel");
const turn = el("p", "lab-turn");
const tall = el("p", "lab-tall");
const hint = el("p", "lab-hint");
for (const b of [bundleButton, sceneButton, moreButton, showButton]) b.type = "button";
strip.append(bundleButton, sceneButton, moreButton);
panel.hidden = true;
panel.setAttribute("role", "dialog");
root.append(strip, showButton, panel, tall, hint, turn);

const pct = (v: number): string => Math.round(v * 100) + " %";
const px = (v: number): string => Math.round(v) + " px";

/** A row of numbers: the name (with its limit in plain words), the value, ok or not ok. */
function row(name: string, value: string, pass?: boolean, limit?: string): HTMLElement {
  const r = el("p", "lab-row");
  const nameNode = el("span", "lab-row__name", name);
  if (limit) nameNode.append(el("small", "lab-row__limit", limit));
  r.append(nameNode, el("span", "lab-row__value", value));
  if (pass !== undefined) {
    const v = el("strong", pass ? "lab-ok" : "lab-bad", label(pass ? "ok" : "notok"));
    r.append(v);
  }
  return r;
}

function group(name: string, children: HTMLElement[]): HTMLElement {
  const g = el("div", "lab-group");
  g.append(el("h2", "lab-group__title", name), ...children);
  return g;
}

function choiceButton(
  text: string,
  pressed: boolean,
  onTap: () => void,
  small?: string,
): HTMLButtonElement {
  const b = el("button", "ui-button lab-choice", text);
  b.type = "button";
  b.setAttribute("aria-pressed", String(pressed));
  if (small) b.append(el("small", "lab-choice__note", small));
  b.addEventListener("click", onTap);
  return b;
}

function segment(
  name: string,
  options: { text: string; on: boolean; tap: () => void; note?: string }[],
  rows = false,
): HTMLElement {
  const box = el("div", rows ? "lab-segment lab-segment--rows" : "lab-segment");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", name);
  for (const o of options) box.append(choiceButton(o.text, o.on, o.tap, o.note));
  return group(name, [box]);
}

function faceSwitch(v: Variant): HTMLElement {
  const g = segment(label("switch.faces"), [
    {
      text: label("faces.same"),
      on: v.faces === "same",
      tap: () => set({ variant: { faces: "same" } }),
    },
    {
      text: label("faces.glass"),
      on: v.faces === "glass",
      tap: () => set({ variant: { faces: "glass" } }),
    },
  ]);
  if (v.faces === "glass") g.append(el("p", "lab-note", label("glass.note")));
  return g;
}

function adopt(next: LabState): void {
  const langChanged = next.lang !== state.lang;
  state = next;
  if (langChanged) applyLanguage(state.lang, document);
  settle();
}

function set(patch: { variant?: Partial<Variant>; scene?: SceneId; lang?: Lang }): void {
  adopt({
    variant: { ...state.variant, ...patch.variant },
    scene: patch.scene ?? state.scene,
    lang: patch.lang ?? state.lang,
  });
}

/** Everything that follows from the state: address, attributes, box, picture, buttons, panel. */
function settle(): void {
  history.replaceState(null, "", "#" + formatHash(state));
  applyAttributes();
  render(current(), state.lang);
  updateGlass();
  live.screen.setSceneAlt(t(altKey, state.lang));
  showPicture();
  paintStrip();
  if (open) paintPanel();
}

function codeText(): string {
  const id = bundleOf(state.variant);
  return id ? id : label("own") + ": " + mixName(state.variant);
}

/** The size the strip takes as a row or as a column (measured, the words differ per language). */
function stripSize(column: boolean): Block {
  strip.classList.toggle("lab-strip--column", column);
  const r = strip.getBoundingClientRect();
  return { w: r.width, h: r.height };
}

function moveTo(node: HTMLElement, p: { x: number; y: number }): void {
  node.style.left = "max(" + p.x + "px, env(safe-area-inset-left))";
  node.style.top = "max(" + p.y + "px, env(safe-area-inset-top))";
}

function clearSpot(node: HTMLElement): void {
  node.style.removeProperty("left");
  node.style.removeProperty("top");
}

/** Everything the page's own buttons must keep clear of: the story box, the faces, the focal objects. */
function obstaclesNow(): Rect[] {
  const s = current();
  const b = boxRect();
  const list: Rect[] = [{ x: b.x - 4, y: b.y - 4, w: b.w + 8, h: b.h + 8 }];
  for (const h of headBoxes(lab, s)) list.push(onScreen(h.box));
  for (const f of FOCAL_BOXES[s.scene] ?? []) list.push(onScreen(f));
  if (getComputedStyle(tall).display !== "none") {
    const r = tall.getBoundingClientRect();
    list.push({ x: r.x, y: r.y, w: r.width, h: r.height });
  }
  return list;
}

const SMALL_BUTTON = 44;

function paintStrip(): void {
  const n = SCENE_IDS.indexOf(state.scene) + 1;
  const id = bundleOf(state.variant);
  bundleButton.textContent = id ? label("bundle", id) : label("mix");
  sceneButton.textContent = label("scene") + " " + n + "/" + SCENE_IDS.length;
  moreButton.textContent = label("more");
  moreButton.setAttribute("aria-expanded", String(open));
  showButton.setAttribute("aria-label", label("show"));
  showButton.title = label("show");
  const win = { w: window.innerWidth, h: window.innerHeight };
  let stripOn = false;
  let showOn = false;
  if (open && !hidden) {
    // The panel is open on purpose: the buttons stay at the corner, above it.
    clearSpot(strip);
    strip.classList.remove("lab-strip--column");
    stripOn = true;
  } else {
    const obstacles = obstaclesNow();
    if (!hidden) {
      strip.hidden = false;
      strip.style.left = "0";
      strip.style.top = "0";
      const sizes = [stripSize(false), stripSize(true)];
      const p = placeControls(win, sizes, obstacles);
      if (p) {
        stripSize(p.size === 1);
        moveTo(strip, p);
        stripOn = true;
      }
    }
    if (!stripOn) {
      // No clear spot for the buttons: one small button, on a clear spot too, or nothing at all.
      const p = placeControls(win, [{ w: SMALL_BUTTON, h: SMALL_BUTTON }], obstacles);
      if (p) {
        moveTo(showButton, p);
        showOn = true;
      }
    }
  }
  strip.hidden = !stripOn;
  showButton.hidden = !showOn;
  panel.hidden = hidden || !open;
  paintHint();
  turn.textContent = label("turn");
  tall.textContent = label("tall");
  document.title = label("title");
}

/** The way back: with no button and no panel, a short hint where it fits (a tap or Esc works anyway). */
function paintHint(): void {
  hint.hidden = true;
  if (!wayBackNeeded()) return;
  hint.textContent = label("hint");
  hint.hidden = false;
  hint.style.left = "0";
  hint.style.top = "0";
  const r = hint.getBoundingClientRect();
  const p = placeControls(
    { w: window.innerWidth, h: window.innerHeight },
    [{ w: r.width, h: r.height }],
    obstaclesNow(),
  );
  if (!p) {
    hint.hidden = true;
    return;
  }
  moveTo(hint, p);
}

function wayBackNeeded(): boolean {
  return needsWayBack({
    strip: !strip.hidden,
    show: !showButton.hidden,
    panel: !panel.hidden,
    quiet,
  });
}

/** Brings the buttons and the panel back from a tap on the picture or a key. */
function wayBack(): void {
  hidden = false;
  open = true;
  paintPanel();
  paintStrip();
}

function paintPanel(): void {
  const keep = panel.scrollTop;
  const v = state.variant;
  const now = cachedReport();
  const sizes = { w: window.innerWidth, h: window.innerHeight };
  const parts: HTMLElement[] = [];

  const head = el("div", "lab-head");
  head.append(el("h1", "lab-head__title", label("title")));
  const close = el("button", "ui-button lab-choice", label("close"));
  close.type = "button";
  close.addEventListener("click", () => toggleMore(false));
  head.append(close);
  parts.push(head);

  const codeBox = el("div", "lab-code");
  codeBox.append(
    el("span", "lab-code__name", label("code")),
    el("strong", "lab-code__value", codeText()),
  );
  const address = el("input", "lab-code__address");
  address.readOnly = true;
  address.value = location.href;
  address.setAttribute("aria-label", label("code"));
  const copy = el("button", "ui-button lab-choice", label("copy"));
  copy.type = "button";
  copy.addEventListener("click", () => {
    address.select();
    const done = (): void => {
      copy.textContent = label("copied");
      window.setTimeout(() => void (copy.textContent = label("copy")), 2500);
    };
    if (navigator.clipboard)
      void navigator.clipboard.writeText(location.href).then(done, () => undefined);
    else if (document.execCommand("copy")) done();
  });
  const hide = el("button", "ui-button lab-choice", label("hide"));
  hide.type = "button";
  hide.addEventListener("click", () => {
    hidden = true;
    paintStrip();
  });
  const actions = el("div", "lab-segment");
  actions.append(copy, hide);
  if (document.fullscreenEnabled) {
    const full = el("button", "ui-button lab-choice", label("fullscreen"));
    full.type = "button";
    full.addEventListener("click", () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen();
    });
    actions.append(full);
  }
  codeBox.append(address, actions);
  parts.push(codeBox);
  if (now) {
    const verdicts = [
      ...Object.values(now[state.lang].aims).filter((a) => typeof a === "object" && "pass" in a),
      { pass: now.contrast.ok },
    ] as { pass: boolean }[];
    const failing = verdicts.filter((a) => !a.pass).length;
    const sum = el(
      "p",
      failing === 0 ? "lab-sum lab-ok" : "lab-sum lab-bad",
      failing === 0
        ? label("allok")
        : failing === 1
          ? label("somenot.one")
          : label("somenot", String(failing)),
    );
    sum.setAttribute("role", "status");
    parts.push(sum);
  }

  parts.push(
    segment(
      label("bundles"),
      BUNDLES.map((b) => ({
        text: label(`bundle.${b.id.toLowerCase()}` as LabelName),
        on: bundleOf(v) === b.id,
        tap: () => set({ variant: b.variant }),
        ...(b.recommended ? { note: label("recommended") } : {}),
      })),
      true,
    ),
  );
  parts.push(
    segment(label("switch.box"), [
      {
        text: label("box.today"),
        on: v.box === "today",
        tap: () => set({ variant: { box: "today" } }),
      },
      { text: label("box.low"), on: v.box === "low", tap: () => set({ variant: { box: "low" } }) },
    ]),
    segment(label("switch.button"), [
      {
        text: label("button.below"),
        on: v.button === "below",
        tap: () => set({ variant: { button: "below" } }),
      },
      {
        text: label("button.beside"),
        on: v.button === "beside",
        tap: () => set({ variant: { button: "beside" } }),
      },
    ]),
    segment(
      label("switch.bg"),
      BACKGROUNDS.map((b) => ({
        text: b.value + " %",
        on: v.bg === b.value,
        tap: () => set({ variant: { bg: b.value } }),
        ...(b.hardToRead ? { note: label("hard") } : {}),
      })),
    ),
    segment(label("switch.choices"), [
      {
        text: label("choices.stacked"),
        on: v.choices === "stacked",
        tap: () => set({ variant: { choices: "stacked" } }),
      },
      {
        text: label("choices.side"),
        on: v.choices === "side",
        tap: () => set({ variant: { choices: "side" } }),
      },
    ]),
    faceSwitch(v),
    segment(label("lang"), [
      { text: "English", on: state.lang === "en", tap: () => set({ lang: "en" }) },
      { text: "Magyar", on: state.lang === "hu", tap: () => set({ lang: "hu" }) },
    ]),
  );

  // This scene: the box and what it covers. A verdict only for the arrival scene (the aim is there).
  const sample = current();
  const box = boxRect();
  const faces = facesOf(sample, box);
  const nowRows: HTMLElement[] = [
    row(
      label("box.height"),
      px(box.h) + " (" + pct(box.h / sizes.h) + " " + label("of.height") + ")",
    ),
  ];
  const seen = headBoxes(lab, sample).map((h) => h.who);
  if (seen.length === 0) nowRows.push(row(label("aim.faces"), label("nofaces")));
  for (const who of ["mira", "lili", "dani"] as const)
    if (seen.includes(who))
      nowRows.push(
        row(
          label(`face.${who}`),
          pct(faces[who]) + " " + label("covered"),
          faceVerdict(state.scene, faces[who]),
          state.scene === "arrival" ? label("limit.most", pct(0)) : undefined,
        ),
      );
  if (v.faces === "glass") {
    nowRows.push(row(label("aim.glass"), glassNow.on ? "50 %" : v.bg + " %"));
    for (const f of glassNow.faces)
      nowRows.push(
        row(label(`face.${f.who as "mira" | "lili" | "dani"}`), label("glass.clear", pct(f.clear))),
      );
    const names = glassNow.faces
      .filter((f) => f.covered >= GLASS_FROM)
      .map((f) => label(`face.${f.who as "mira" | "lili" | "dani"}`) + " " + pct(f.covered))
      .join(", ");
    const why = !glassNow.sideways
      ? label("glass.off")
      : glassNow.byHand
        ? label("glass.hand", glassNow.on ? "50 %" : v.bg + " %")
        : glassNow.on
          ? label("glass.here", names)
          : label("glass.solid", v.bg + " %");
    nowRows.push(el("p", "lab-note", why));
  }
  parts.push(group(label("now") + ": " + label(`scene.${state.scene}`), nowRows));

  if (!now) {
    // The first look at this size and these switches: measure in small slices, then paint again.
    parts.push(el("p", "lab-note", label("measuring")));
    // Switching very fast can outrun the measuring; the numbers are asked for again a moment later.
    const again = (): void => {
      if (open && !cachedReport()) paintPanel();
    };
    report().then(
      () => {
        if (open) paintPanel();
      },
      () => void window.setTimeout(again, 300),
    );
  } else {
    // All lines at this size, per language.
    const a = now[state.lang].aims;
    const rows: HTMLElement[] = [
      row(label("size"), sizes.w + " x " + sizes.h),
      row(
        label("aim.median"),
        pct(a.medianArea.value) + " " + label("of.area"),
        a.medianArea.pass,
        label("limit.most", pct(AIM.medianAreaShare)),
      ),
      row(
        label("aim.longest"),
        pct(a.longestArea.value) + " " + label("of.area"),
        a.longestArea.pass,
        label("limit.most", pct(AIM.longestAreaShare)),
      ),
      row(
        label("aim.faces"),
        pct(a.faces?.value ?? 0),
        a.faces?.pass ?? true,
        label("limit.most", pct(0)),
      ),
      row(
        label("aim.menu2"),
        px(a.menu2.value),
        a.menu2.pass,
        label("limit.most", px(AIM.menu2MaxPx)),
      ),
      row(
        label("aim.menu5"),
        pct(a.menu5.value) + " " + label("of.height"),
        a.menu5.pass,
        label("limit.most", pct(AIM.menu5MaxShare)),
      ),
      row(
        label("aim.text"),
        px(a.text.value),
        a.text.pass,
        label("limit.least", px(AIM.minTextPx)),
      ),
      row(
        label("aim.targets"),
        px(a.targets.value),
        a.targets.pass,
        label("limit.least", px(AIM.minTargetPx)),
      ),
      row(
        label("aim.hu"),
        pct(now.hu.input.huLongestBox / sizes.h) +
          " " +
          label("of.height") +
          (a.huMarked ? " (" + label("marked") + ")" : ""),
      ),
      row(
        label("aim.contrast"),
        contrastOnWhite(v.bg, "text").toFixed(2) +
          " : 1" +
          (now.contrast.ok ? "" : " (" + label("hard") + ")"),
        now.contrast.ok,
        label("limit.least", TEXT_CONTRAST_MIN + " : 1"),
      ),
      row(label("aim.frame"), contrastOnWhite(v.bg, "frame").toFixed(2) + " : 1"),
      ...(now.contrast.edge === undefined
        ? []
        : [
            row(
              label("aim.edge"),
              now.contrast.edge.toFixed(2) + " : 1",
              now.contrast.edge >= TEXT_CONTRAST_MIN,
              label("limit.least", TEXT_CONTRAST_MIN + " : 1"),
            ),
          ]),
      row(label("aim.hole"), pct(a.focal["hole_under_menu2"] ?? 1)),
      row(label("aim.book"), pct(a.focal["guest_book_loft"] ?? 1)),
    ];
    parts.push(group(label("all"), rows));
  }
  parts.push(el("p", "lab-note", label("recommendation")));

  panel.replaceChildren(...parts);
  panel.scrollTop = keep;
}

function toggleMore(on: boolean): void {
  open = on;
  if (on) paintPanel();
  paintStrip();
}

bundleButton.addEventListener("click", () => {
  const at = BUNDLES.findIndex((b) => bundleOf(state.variant) === b.id);
  const next = BUNDLES[(at + 1) % BUNDLES.length];
  if (next) set({ variant: next.variant });
});
sceneButton.addEventListener("click", () => {
  const at = SCENE_IDS.indexOf(state.scene);
  set({ scene: SCENE_IDS[(at + 1) % SCENE_IDS.length] ?? "arrival" });
});
moreButton.addEventListener("click", () => toggleMore(!open));
showButton.addEventListener("click", () => {
  hidden = false;
  paintStrip();
  // No clear spot for the three buttons: the panel has all of them.
  if (strip.hidden && !open) toggleMore(true);
});

// Escape closes the panel (a keyboard on a desktop); with nothing on screen, Escape or M brings it back.
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (wayBackNeeded() && (e.key === "Escape" || e.key === "m" || e.key === "M")) {
    e.preventDefault();
    wayBack();
    return;
  }
  if (e.key === "Escape" && open && !hidden) {
    toggleMore(false);
    moreButton.focus();
  }
});

// A tap on the picture, outside the story box and every button, brings the panel back when the
// page has no button on screen (no clear spot, or after "Hide the buttons").
document.addEventListener("click", (e) => {
  if (!wayBackNeeded()) return;
  const target = e.target instanceof Element ? e.target : undefined;
  if (target?.closest("button, a, input, .lab-panel")) return;
  if (onStoryBox({ x: e.clientX, y: e.clientY }, boxRect())) return;
  wayBack();
});

// A pasted variant link in an open tab: the address changes without a reload.
window.addEventListener("hashchange", () => {
  const next = parseHash(location.hash);
  if (!/(^|[#&])lang=/u.test(location.hash)) next.lang = state.lang;
  if (formatHash(next) !== formatHash(state)) adopt(next);
});

let resizing = 0;
window.addEventListener("resize", () => {
  window.clearTimeout(resizing);
  resizing = window.setTimeout(() => settle(), 120);
});

applyLanguage(state.lang, document);
settle();
void startPixi();

/** How much of each object the page's own buttons cover, measured on the real page (0 to 1). */
export interface Coverage {
  control: "strip" | "show" | "none";
  box: number;
  faces: number;
  focal: number;
  /** The smallest side of a visible button, px. */
  smallest: number;
}

function coverage(): Coverage {
  const node = !strip.hidden ? strip : !showButton.hidden ? showButton : undefined;
  if (!node) return { control: "none", box: 0, faces: 0, focal: 0, smallest: 0 };
  const c = node.getBoundingClientRect();
  const s = current();
  const rect = { x: c.x, y: c.y, w: c.width, h: c.height };
  const max = (list: Rect[]): number => Math.max(0, ...list.map((o) => coveredShare(o, rect)));
  const buttons = node === strip ? [...strip.querySelectorAll("button")] : [showButton];
  return {
    control: node === strip ? "strip" : "show",
    box: max([boxRect()]),
    faces: max(headBoxes(lab, s).map((h) => onScreen(h.box))),
    focal: max((FOCAL_BOXES[s.scene] ?? []).map((f) => onScreen(f))),
    smallest: Math.min(
      ...buttons.map((b) => {
        const r = b.getBoundingClientRect();
        return Math.min(r.width, r.height);
      }),
    ),
  };
}

declare global {
  interface Window {
    variantsLab: {
      report(): Promise<Report>;
      set(address: string): void;
      /** For the tool: hide or show its own buttons, so a picture shows only the game. */
      controls(on: boolean): void;
      pictureFailed(): boolean;
      coverage(): Coverage;
      /** Is the box see-through here, and how much of each touched face is behind clear glass. */
      glass(): GlassNow;
    };
  }
}

window.variantsLab = {
  report,
  set: (address) => {
    adopt(parseHash(address));
  },
  controls: (on) => {
    hidden = !on;
    quiet = !on;
    open = false;
    paintStrip();
  },
  pictureFailed: () => pixiFailed,
  coverage,
  glass: () => glassNow,
};
