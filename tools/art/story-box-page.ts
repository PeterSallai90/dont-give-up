// The page of tools/art/story-box.ts, bundled into the headless browser: the real story screen
// (mountStoryScreen) with the real css, nothing hand-made. It shows one screen of the story walk
// at a time and measures the box and its parts. No story text or option text lives here.
import { setLanguage, type Language } from "../../src/i18n";
import type { StoryScreen } from "../../src/game/story-view";
import { choiceGrid } from "../../src/game/box-layout";
import { linesOf } from "../../src/ui/choice-layout";
import { mountStoryScreen } from "../../src/ui/story-screen";

/** What the page reports about one screen, in css px of the window. */
export interface PageMeasure {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  /** The height of the stage above the box. */
  stageHeight: number;
  /** The smallest font size of the line and of the buttons shown. */
  minText: number;
  /** The smallest width and height of a Continue or option button shown. */
  minW: number;
  minH: number;
  /** The smallest gap between two options (cell to cell, row to row); -1 with fewer than two. */
  gap: number;
  /** The columns of the menu (data-cols); 0 when it is stacked or there is no menu. */
  cols: number;
  /** The box scrolls (its content is higher than the box). */
  scrolls: boolean;
  /** The top of the first option; -1 without a menu. */
  firstOptionTop: number;
}

/** What the tool hands in (a screen of the story walk). */
interface PageScreen {
  lang: Language;
  scene: string;
  text: string;
  options?: string[];
}

const rootEl = document.getElementById("ui-root") as HTMLElement;
let ui: ReturnType<typeof mountStoryScreen> | undefined;
let current: Language | undefined;
let seq = 0;

function mount(lang: Language): void {
  ui?.destroy();
  rootEl.replaceChildren();
  setLanguage(lang);
  document.documentElement.lang = lang;
  ui = mountStoryScreen(rootEl, { continue() {}, pick() {}, closeCard() {} });
  current = lang;
}

const q = (sel: string): HTMLElement => rootEl.querySelector<HTMLElement>(sel) as HTMLElement;
const shown = (e: HTMLElement): boolean => !e.hidden && e.getClientRects().length > 0;

function show(s: PageScreen): void {
  if (current !== s.lang || !ui) mount(s.lang);
  const screen: StoryScreen = s.options
    ? { kind: "choice", text: s.text, options: s.options.map((text, index) => ({ index, text })) }
    : { kind: "line", text: s.text };
  ui?.update({
    screen,
    busy: false,
    scene: s.scene === "" ? undefined : s.scene,
    focus: "lines",
    seq: ++seq,
  });
}

/** The smallest gap between neighbours: along a row and from one row to the next. */
function smallestGap(options: readonly DOMRect[]): number {
  const rows: DOMRect[][] = [];
  for (const o of options) {
    const row = rows.find((r) => Math.abs((r[0] as DOMRect).top - o.top) < 2);
    if (row) row.push(o);
    else rows.push([o]);
  }
  const gaps: number[] = [];
  rows.forEach((row, i) => {
    row.forEach((o, k) => {
      const prev = row[k - 1];
      if (prev) gaps.push(o.left - prev.right);
    });
    const next = rows[i + 1];
    if (next) gaps.push((next[0] as DOMRect).top - Math.max(...row.map((o) => o.bottom)));
  });
  return gaps.length ? Math.min(...gaps) : -1;
}

function measure(): PageMeasure {
  const box = q(".story-screen__box");
  const r = box.getBoundingClientRect();
  const buttons = [...rootEl.querySelectorAll<HTMLElement>(".story-screen__box button")].filter(
    shown,
  );
  const fonts = [q(".story-screen__line"), ...buttons]
    .filter(shown)
    .map((e) => Number.parseFloat(getComputedStyle(e).fontSize));
  const rects = buttons.map((b) => b.getBoundingClientRect());
  const options = [...rootEl.querySelectorAll<HTMLElement>(".story-choice")]
    .filter(shown)
    .map((b) => b.getBoundingClientRect());
  return {
    top: r.top,
    left: r.left,
    right: r.right,
    bottom: r.bottom,
    width: r.width,
    height: r.height,
    stageHeight: ui ? ui.stage.getBoundingClientRect().height : 0,
    minText: fonts.length ? Math.min(...fonts) : 0,
    minW: rects.length ? Math.min(...rects.map((x) => x.width)) : 0,
    minH: rects.length ? Math.min(...rects.map((x) => x.height)) : 0,
    gap: smallestGap(options),
    cols: Number(q(".story-screen__choices").getAttribute("data-cols") ?? 0),
    scrolls: box.scrollHeight > box.clientHeight + 1,
    firstOptionTop: options[0]?.top ?? -1,
  };
}

const round = (n: number): number => Math.round(n * 100) / 100;

const boxPage = {
  /** Shows every screen and measures it; the numbers are rounded to 0.01 px. */
  run(screens: PageScreen[]): PageMeasure[] {
    return screens.map((s) => {
      show(s);
      return Object.fromEntries(
        Object.entries(measure()).map(([k, v]) => [k, typeof v === "number" ? round(v) : v]),
      ) as unknown as PageMeasure;
    });
  },
  /** One screen, for the picture tools. */
  show,
  /**
   * The stack decision of the menu on show: its columns (0 = stacked) and the lines every label
   * needs with the columns of the grid set (as the decision counts them), measured and restored.
   */
  stack(s: PageScreen): { cols: number; lines: number[] } {
    show(s);
    const group = q(".story-screen__choices");
    const was = group.getAttribute("data-cols");
    const buttons = [...group.querySelectorAll<HTMLElement>("button")];
    group.setAttribute("data-cols", String(choiceGrid(buttons.length).columns));
    const lines = buttons.map(linesOf);
    if (was === null) group.removeAttribute("data-cols");
    else group.setAttribute("data-cols", was);
    return { cols: Number(was ?? 0), lines };
  },
  /** The columns and the box now on show, without showing anything. */
  state(): { cols: number; top: number; height: number } {
    const r = q(".story-screen__box").getBoundingClientRect();
    const cols = Number(q(".story-screen__choices").getAttribute("data-cols") ?? 0);
    return { cols, top: round(r.top), height: round(r.height) };
  },
  /** Resolves after two animation frames. */
  frames: (): Promise<void> =>
    new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  /** The width of a fixed text in the body font: another font gives another number. */
  probe(): number {
    if (!ui) mount("en");
    const span = document.createElement("span");
    span.className = "story-screen__line";
    span.style.cssText = "position:absolute;white-space:nowrap;left:0;top:0";
    span.textContent = "Probe: the quick brown fox jumps over the lazy dog 0123456789 WMwmil";
    rootEl.append(span);
    const w = span.getBoundingClientRect().width;
    span.remove();
    return round(w);
  },
};

(window as unknown as { boxPage: typeof boxPage }).boxPage = boxPage;
