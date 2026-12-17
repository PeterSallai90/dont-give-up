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
import { coverFit } from "../game/scene-fit";
import { SceneDisplay } from "../game/scene-display";
import { createPixiView, type PixiView } from "../game/pixi-view";
import { createFrameClock } from "../ui/frame-clock";
import { mountStoryScreen } from "../ui/story-screen";
import type { StoryViewState } from "../game/story-view";
import { applyLanguage } from "../i18n/document";
import { detectLanguage, t } from "../i18n";
import { label, type LabelName } from "./variants-labels";
import { el } from "../ui/dom";
import { layoutChoices } from "./variants-layout";
import data from "./variants-data.json";
import {
  AIM,
  BACKGROUNDS,
  BUNDLES,
  SCENE_IDS,
  bundleOf,
  checkAims,
  codeOf,
  contrastOnWhite,
  coveredShare,
  formatHash,
  headBoxes,
  meetsTextContrast,
  parseHash,
  pickSample,
  sampleOf,
  screensOf,
  stats,
  type AimInput,
  type AimResult,
  type LabState,
  type Lang,
  type Rect,
  type SceneId,
  type Sample,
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

function applyAttributes(): void {
  const d = document.documentElement.dataset;
  d["box"] = state.variant.box;
  d["button"] = state.variant.button;
  d["bg"] = String(state.variant.bg);
  d["choices"] = state.variant.choices;
}

// ---- the story box -----------------------------------------------------------------------------

const screen = mountStoryScreen(
  root,
  { continue: () => undefined, pick: () => undefined, closeCard: () => undefined },
  () => undefined,
);

const part = <T extends HTMLElement>(cls: string): T => {
  const node = root.querySelector<T>(".story-screen__" + cls);
  if (!node) throw new Error("no ." + cls);
  return node;
};

/** Puts one story screen into the real box and settles the side-by-side choices. */
function render(sample: Sample, lang: Lang): void {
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
}

function boxRect(): Rect {
  const r = part("box").getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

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
      onShown: () => undefined,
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

/** The share of the focal box (by name) that stays visible under the box. */
function visibleShare(scene: string, what: RegExp, box: Rect): number {
  const f = FOCAL_BOXES[scene]?.find((b) => what.test(b.what));
  return f ? 1 - coveredShare(onScreen(f), box) : 1;
}

export interface LangNumbers {
  input: AimInput;
  aims: AimResult;
  /** The box height of the longest and the median line in px, and the area shares. */
  lines: { median: number; p90: number; max: number };
  /** Smallest gap between the end of a line's text and Continue, beside it (px), 0 if none. */
  textGap: number;
  /** The largest height difference between the buttons of one menu (px); 0 is even. */
  uneven: number;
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

/** Every story line of one language through the real box, at this window size. */
function measureLang(lang: Lang, huLongestBox: number): LangNumbers {
  const lines: number[] = [];
  const menu: Record<number, number> = {};
  let minText = Infinity;
  const target = { w: Infinity, h: Infinity };
  let textGap = Infinity;
  let uneven = 0;
  for (const s of screensOf(lab, lang)) {
    render(sampleOf(s), lang);
    const h = boxRect().h;
    const cont = part("continue");
    if (!s.options && !cont.hidden) {
      // Beside the text: the gap from the end of the last text line to the button.
      const text = textRight(part("line"));
      const b = cont.getBoundingClientRect();
      if (b.left > text.right && text.top < b.bottom && text.bottom > b.top)
        textGap = Math.min(textGap, b.left - text.right);
    }
    if (s.options) {
      const heights = [...part("choices").querySelectorAll("button")].map(
        (b) => b.getBoundingClientRect().height,
      );
      uneven = Math.max(uneven, Math.max(...heights) - Math.min(...heights));
    }
    if (s.options) menu[s.options.length] = Math.max(menu[s.options.length] ?? 0, h);
    else lines.push(h);
    for (const c of ["line", "continue"]) {
      const node = part(c);
      if (!node.hidden) minText = Math.min(minText, parseFloat(getComputedStyle(node).fontSize));
    }
    for (const b of part("box").querySelectorAll<HTMLElement>("button")) {
      if (b.hidden || b.closest("[hidden]")) continue;
      const r = b.getBoundingClientRect();
      minText = Math.min(minText, parseFloat(getComputedStyle(b).fontSize));
      target.w = Math.min(target.w, r.width);
      target.h = Math.min(target.h, r.height);
    }
  }
  const arrival = pickSample(lab, "arrival", lang);
  render(arrival, lang);
  const arrivalBox = boxRect();
  const faces = facesOf(arrival, arrivalBox);
  render(pickSample(lab, "menu2", lang), lang);
  const hole = visibleShare("cabin", /hole/u, boxRect());
  render(pickSample(lab, "loft", lang), lang);
  const book = visibleShare("cabin_loft", /guest book/u, boxRect());
  const st = stats(lines);
  const input: AimInput = {
    screen: { w: window.innerWidth, h: window.innerHeight },
    boxWidth: arrivalBox.w,
    medianBox: st.median,
    longestBox: st.max,
    huLongestBox: lang === "hu" ? st.max : huLongestBox,
    menu2Box: menu[2] ?? 0,
    menu5Box: menu[5] ?? 0,
    faces,
    minTextPx: minText,
    minTargetPx: target,
    focal: { hole_under_menu2: hole, guest_book_loft: book },
  };
  return {
    input,
    aims: checkAims(input),
    lines: st,
    textGap: Number.isFinite(textGap) ? textGap : 0,
    uneven,
  };
}

export interface Report {
  window: { w: number; h: number };
  code: string;
  variant: Variant;
  contrast: { text: number; frame: number; ok: boolean };
  en: LangNumbers;
  hu: LangNumbers;
}

/** The numbers of the current combination at this window size; the tool reads them. */
function report(): Report {
  const hu0 = measureLang("hu", 0);
  const hu = measureLang("hu", hu0.lines.max);
  const en = measureLang("en", hu0.lines.max);
  const bg = state.variant.bg;
  // The numbers moved the box through every line: put the screen on show back.
  render(current(), state.lang);
  return {
    window: { w: window.innerWidth, h: window.innerHeight },
    code: codeOf(state.variant),
    variant: state.variant,
    contrast: {
      text: contrastOnWhite(bg, "text"),
      frame: contrastOnWhite(bg, "frame"),
      ok: meetsTextContrast(bg),
    },
    en,
    hu,
  };
}

// ---- the panel ---------------------------------------------------------------------------------

const strip = el("div", "lab-strip");
const bundleButton = el("button", "ui-button lab-button");
const sceneButton = el("button", "ui-button lab-button");
const moreButton = el("button", "ui-button lab-button");
const showButton = el("button", "ui-button lab-button lab-show");
const panel = el("div", "lab-panel");
const turn = el("p", "lab-turn");
const tall = el("p", "lab-tall");
for (const b of [bundleButton, sceneButton, moreButton, showButton]) b.type = "button";
strip.append(bundleButton, sceneButton, moreButton);
panel.hidden = true;
panel.setAttribute("role", "dialog");
root.append(strip, showButton, panel, tall, turn);

const pct = (v: number): string => Math.round(v * 100) + " %";
const px = (v: number): string => Math.round(v) + " px";

function row(name: string, value: string, pass?: boolean): HTMLElement {
  const r = el("p", "lab-row");
  r.append(el("span", "lab-row__name", name), el("span", "lab-row__value", value));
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

function set(patch: { variant?: Partial<Variant>; scene?: SceneId; lang?: Lang }): void {
  const next: LabState = {
    variant: { ...state.variant, ...patch.variant },
    scene: patch.scene ?? state.scene,
    lang: patch.lang ?? state.lang,
  };
  const langChanged = next.lang !== state.lang;
  state = next;
  if (langChanged) applyLanguage(state.lang, document);
  settle();
}

/** Everything that follows from the state: address, attributes, box, picture, buttons, panel. */
function settle(): void {
  history.replaceState(null, "", "#" + formatHash(state));
  applyAttributes();
  render(current(), state.lang);
  showPicture();
  paintStrip();
  if (open) paintPanel();
}

function codeText(): string {
  const id = bundleOf(state.variant);
  return id ? id : label("own") + " " + codeOf(state.variant);
}

function paintStrip(): void {
  const n = SCENE_IDS.indexOf(state.scene) + 1;
  bundleButton.textContent = label("bundle") + " " + (bundleOf(state.variant) ?? "?");
  sceneButton.textContent = label("scene") + " " + n + "/" + SCENE_IDS.length;
  moreButton.textContent = label("more");
  moreButton.setAttribute("aria-expanded", String(open));
  showButton.textContent = label("show");
  strip.hidden = hidden;
  showButton.hidden = !hidden;
  panel.hidden = hidden || !open;
  turn.textContent = label("turn");
  tall.textContent = label("tall");
  document.title = label("title");
}

function paintPanel(): void {
  const keep = panel.scrollTop;
  const v = state.variant;
  const now = report();
  const sizes = now.window;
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
    const done = (): void => void (copy.textContent = label("copied"));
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
  const verdicts = [
    ...Object.values(now[state.lang].aims).filter((a) => typeof a === "object" && "pass" in a),
    { pass: now.contrast.ok },
  ] as { pass: boolean }[];
  const failing = verdicts.filter((a) => !a.pass).length;
  const sum = el(
    "p",
    failing === 0 ? "lab-sum lab-ok" : "lab-sum lab-bad",
    failing === 0 ? label("allok") : failing + " " + label("somenot"),
  );
  sum.setAttribute("role", "status");
  parts.push(sum);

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
    segment(label("lang"), [
      { text: "English", on: state.lang === "en", tap: () => set({ lang: "en" }) },
      { text: "Magyar", on: state.lang === "hu", tap: () => set({ lang: "hu" }) },
    ]),
  );

  // This scene: the box and what it covers.
  const sample = current();
  const box = boxRect();
  const faces = facesOf(sample, box);
  const nowRows: HTMLElement[] = [
    row(
      label("box.height"),
      px(box.h) + " (" + pct(box.h / sizes.h) + " " + label("of.screen") + ")",
    ),
  ];
  const seen = headBoxes(lab, sample).map((h) => h.who);
  if (seen.length === 0) nowRows.push(row(label("aim.faces"), label("nofaces")));
  for (const who of ["mira", "lili", "dani"] as const)
    if (seen.includes(who))
      nowRows.push(row(label(`face.${who}`), pct(faces[who]), faces[who] === 0));
  parts.push(group(label("now") + ": " + label(`scene.${state.scene}`), nowRows));

  // All lines at this size, per language.
  const lang = state.lang;
  const n = now[lang];
  const a = n.aims;
  const rows: HTMLElement[] = [
    row(label("size"), sizes.w + " x " + sizes.h),
    row(label("aim.median"), pct(a.medianArea.value) + " " + label("of.screen"), a.medianArea.pass),
    row(
      label("aim.longest"),
      pct(a.longestArea.value) + " " + label("of.screen"),
      a.longestArea.pass,
    ),
    row(label("aim.faces"), pct(a.faces?.value ?? 0), a.faces?.pass ?? true),
    row(label("aim.menu2"), px(a.menu2.value) + " (" + AIM.menu2MaxPx + ")", a.menu2.pass),
    row(label("aim.menu5"), pct(a.menu5.value) + " " + label("of.screen"), a.menu5.pass),
    row(label("aim.text"), px(a.text.value), a.text.pass),
    row(label("aim.targets"), px(a.targets.value), a.targets.pass),
    row(
      label("aim.hu"),
      pct(now.hu.input.huLongestBox / sizes.h) + (a.huMarked ? " (" + label("marked") + ")" : ""),
    ),
    row(
      label("aim.contrast"),
      contrastOnWhite(v.bg, "text").toFixed(2) +
        " : 1" +
        (now.contrast.ok ? "" : " (" + label("hard") + ")"),
      now.contrast.ok,
    ),
    row(label("aim.hole"), pct(a.focal["hole_under_menu2"] ?? 1)),
    row(label("aim.book"), pct(a.focal["guest_book_loft"] ?? 1)),
  ];
  parts.push(group(label("all"), rows));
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
});

let resizing = 0;
window.addEventListener("resize", () => {
  window.clearTimeout(resizing);
  resizing = window.setTimeout(() => settle(), 120);
});

applyLanguage(state.lang, document);
settle();
void startPixi();

declare global {
  interface Window {
    variantsLab: {
      report(): Report;
      set(address: string): void;
      /** For the tool: hide or show its own buttons, so a picture shows only the game. */
      controls(on: boolean): void;
      pictureFailed(): boolean;
    };
  }
}

window.variantsLab = {
  report,
  set: (address) => {
    state = parseHash(address);
    applyLanguage(state.lang, document);
    settle();
  },
  controls: (on) => {
    hidden = !on;
    open = false;
    paintStrip();
  },
  pictureFailed: () => pixiFailed,
};
