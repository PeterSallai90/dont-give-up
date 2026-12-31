// The page of tools/art/minigame-host.ts, bundled into the headless browser: the real story screen,
// host view, view model, handoff and dev stub (?devband=1) with the real css and a fake story flow.
// It plays one trigger step of the story walk and measures the parts. No story text lives here.
import { installDevBand } from "../../src/dev/devband";
import { MinigameHandoff } from "../../src/game/minigame-handoff";
import { StoryViewModel, type StoryFlow } from "../../src/game/story-view";
import { setLanguage, type Language } from "../../src/i18n";
import { createRegistry } from "../../src/minigames/registry";
import type { GameMode, MinigameModule } from "../../src/minigames/types";
import type { StoryStep } from "../../src/story/runner";
import { el } from "../../src/ui/dom";
import { mountMinigameHost, type MinigameHostView } from "../../src/ui/minigame-host";
import { mountStoryScreen } from "../../src/ui/story-screen";

/** A button of the round and the stage around it, for real wheel input (AC 6). */
export interface Reach {
  label: string;
  /** Wholly inside the stage and hit by a pointer. */
  seen: boolean;
  /** Where the wheel turns: a point of the stage. */
  x: number;
  y: number;
  /** 1: the button is further down, -1: further up. */
  dir: 1 | -1;
  /** The scroll position of the stage and the last one it has. */
  top: number;
  max: number;
}

/** A rectangle in css px. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HostMeasure {
  phase: string;
  host: Rect | null;
  actions: Rect | null;
  box: Rect | null;
  gear: Rect;
  stage: Rect;
  blank: boolean;
  line: string;
  /** Text rows of the line on show. */
  rows: number;
  /** Every row of the line on show is inside the box and the window. */
  whole: boolean;
  /** Parts that scroll: stage, box, host, page. */
  scrolls: string[];
  /** The smallest height and width of a button shown in the result row. */
  minButton: number;
}

const rootEl = document.getElementById("ui-root") as HTMLElement;
let ui: ReturnType<typeof mountStoryScreen> | undefined;
let view: MinigameHostView | undefined;
let vm: StoryViewModel | undefined;
let handoff: MinigameHandoff | undefined;
let pendingReady: (() => void) | undefined;
let rounds = 0;
let clock = 0;

const registry = createRegistry();
let stub: MinigameModule | undefined;
installDevBand("?devband=1", { setOverride: (m) => (stub = m) });
// The stub is ready at once; hold ready() back, so the waiting state can be measured.
registry.setFallback({
  play(input, mode, ready, host) {
    rounds++;
    return (stub as MinigameModule).play(input, mode, () => (pendingReady = ready), host);
  },
});

const settle = async (): Promise<void> => {
  await new Promise((done) => setTimeout(done, 0));
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
};

function mount(lang: Language, mode: GameMode): void {
  vm?.detach();
  view?.destroy();
  ui?.destroy();
  rootEl.replaceChildren();
  pendingReady = undefined;
  rounds = 0;
  setLanguage(lang);
  document.documentElement.lang = lang;
  const gear = el("button", "settings-button");
  const model = new StoryViewModel({
    onChange: (s) => {
      ui?.update(s);
      if (handoff) view?.update(handoff.state, s.busy);
    },
    onTrigger: (ctx) => handoff?.onTrigger(ctx),
    now: () => clock,
  });
  handoff = new MinigameHandoff({
    registry,
    modeSource: { getMode: () => mode },
    host: () => (view as MinigameHostView).element,
    onChange: (s) => view?.update(s, model.state.busy),
  });
  vm = model;
  ui = mountStoryScreen(rootEl, model, () => gear.focus());
  rootEl.append(gear);
  view = mountMinigameHost(ui.stage, handoff, {
    focusGear: () => gear.focus(),
    focusStory: () => ui?.focusBox(),
  });
}

const after: StoryStep = { lines: [{ text: "After.", tags: [] }], choices: [], ended: false };

function fakeFlow(step: StoryStep): StoryFlow {
  return {
    scene: undefined,
    next: () => Promise.resolve(step),
    accept: () => Promise.resolve(after),
    choose: () => Promise.resolve(),
  };
}

const q = (sel: string): HTMLElement => rootEl.querySelector<HTMLElement>(sel) as HTMLElement;

function rect(e: HTMLElement): Rect | null {
  if (e.getClientRects().length === 0) return null;
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}

function measure(): HostMeasure {
  const box = q(".story-screen__box");
  const stage = q(".story-screen__stage");
  const host = q(".minigame-host");
  const line = q(".story-screen__line");
  const blank = box.hasAttribute("data-blank");
  const page = document.documentElement;
  const over = (e: HTMLElement): boolean =>
    e.getClientRects().length > 0 &&
    (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1);
  const range = document.createRange();
  range.selectNodeContents(line);
  const buttons = [...rootEl.querySelectorAll<HTMLElement>(".minigame-actions__button")]
    .map(rect)
    .filter((r) => r !== null);
  const rowRects = line.hidden ? [] : [...range.getClientRects()];
  const frame = box.getBoundingClientRect();
  const whole = rowRects.every(
    (r) =>
      r.left >= Math.max(frame.left, 0) - 0.5 &&
      r.right <= Math.min(frame.right, innerWidth) + 0.5 &&
      r.top >= Math.max(frame.top, 0) - 0.5 &&
      r.bottom <= Math.min(frame.bottom, innerHeight) + 0.5,
  );
  return {
    phase: handoff?.state.phase ?? "",
    host: rect(host),
    actions: rect(q(".minigame-actions")),
    box: blank ? null : rect(box),
    gear: rect(q(".settings-button")) as Rect,
    stage: rect(stage) as Rect,
    blank,
    line: line.hidden ? "" : line.textContent,
    rows: new Set(rowRects.map((r) => Math.round(r.top))).size,
    whole,
    scrolls: [
      ...(over(stage) ? ["stage"] : []),
      ...(!blank && over(box) ? ["box"] : []),
      ...(over(host) ? ["host"] : []),
      ...(page.scrollHeight > innerHeight || page.scrollWidth > innerWidth ? ["page"] : []),
    ],
    minButton: buttons.length ? Math.min(...buttons.flatMap((r) => [r.w, r.h])) : 0,
  };
}

let moduleElement: Element | null = null;

const hostPage = {
  /** Plays the step up to the trigger screen: the round is waiting. */
  async start(lang: Language, mode: GameMode, step: StoryStep): Promise<void> {
    mount(lang, mode);
    vm?.attach(fakeFlow(step));
    await settle();
    for (let i = 0; i < step.lines.length && vm?.state.screen.kind === "line"; i++) {
      clock += 1000;
      vm.continue();
      await settle();
    }
  },
  /** Plays the step as `start` does and measures every line before the trigger screen. */
  async leadIn(lang: Language, mode: GameMode, step: StoryStep): Promise<HostMeasure[]> {
    mount(lang, mode);
    vm?.attach(fakeFlow(step));
    await settle();
    const lines: HostMeasure[] = [];
    for (let i = 0; i < step.lines.length && vm?.state.screen.kind === "line"; i++) {
      lines.push(measure());
      clock += 1000;
      vm.continue();
      await settle();
    }
    return lines;
  },
  /** A reload at this trigger step: the resumed round, waiting. */
  async resume(lang: Language, mode: GameMode, step: StoryStep): Promise<void> {
    mount(lang, mode);
    vm?.attach(fakeFlow(step), step);
    await settle();
  },
  async ready(): Promise<void> {
    pendingReady?.();
    pendingReady = undefined;
    moduleElement = q(".minigame-host").firstElementChild;
    await settle();
  },
  /** The stub's "fair" button, then the result. */
  async finish(): Promise<void> {
    rootEl.querySelectorAll<HTMLButtonElement>(".dev-band button")[1]?.click();
    await settle();
  },
  /** Try again (the first of two) or Continue (the last) of the result row. */
  async act(which: "retry" | "continue"): Promise<void> {
    const all = rootEl.querySelectorAll<HTMLButtonElement>(".minigame-actions__button");
    all[which === "retry" ? 0 : all.length - 1]?.click();
    await settle();
  },
  async measure(): Promise<HostMeasure> {
    await settle();
    return measure();
  },
  /** The rounds started, and whether the module's element is still the one in the host. */
  round(): { rounds: number; same: boolean } {
    return { rounds, same: q(".minigame-host").firstElementChild === moduleElement };
  },
  /**
   * The i-th button shown in the stage and where to turn the wheel to reach it; null past the
   * last one. Nothing is scrolled by script here: scripts also scroll an overflow: hidden stage.
   */
  async reach(i: number): Promise<Reach | null> {
    await settle();
    const stage = q(".story-screen__stage");
    const b = [...stage.querySelectorAll<HTMLElement>("button")].filter(
      (e) => e.getClientRects().length > 0,
    )[i];
    if (!b) return null;
    const r = b.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const x = s.x + s.width / 2;
    // The stage itself takes no pointer: the wheel turns over a part of it.
    let y = Math.max(s.top, 0) + 1;
    while (y < Math.min(s.bottom, innerHeight) - 1) {
      if (stage.contains(document.elementFromPoint(x, y))) break;
      y += 2;
    }
    return {
      label: b.textContent,
      seen: r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5 && b.contains(hit),
      x,
      y,
      dir: r.bottom > s.bottom + 0.5 ? 1 : -1,
      top: stage.scrollTop,
      max: stage.scrollHeight - stage.clientHeight,
    };
  },
  /** Back to the top of the stage, for the next phase. */
  async rewind(): Promise<void> {
    q(".story-screen__stage").scrollTop = 0;
    await settle();
  },
};

export type HostPage = typeof hostPage;

(window as unknown as { hostPage: HostPage }).hostPage = hostPage;
