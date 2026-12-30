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
  glass: boolean;
  line: string;
  /** Text rows of the line on show. */
  rows: number;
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
installDevBand("?devband=1", { setFallback: (m) => (stub = m) });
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
  return {
    phase: handoff?.state.phase ?? "",
    host: rect(host),
    actions: rect(q(".minigame-actions")),
    box: blank ? null : rect(box),
    gear: rect(q(".settings-button")) as Rect,
    stage: rect(stage) as Rect,
    blank,
    glass: box.hasAttribute("data-glass"),
    line: line.hidden ? "" : line.textContent,
    rows: line.hidden ? 0 : new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size,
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
  /** Scrolls every control of the round into view; returns those that stay cut off (AC 6). */
  async unreachable(): Promise<string[]> {
    await settle();
    const stage = q(".story-screen__stage");
    const out: string[] = [];
    for (const b of stage.querySelectorAll<HTMLElement>("button")) {
      if (b.getClientRects().length === 0) continue;
      b.scrollIntoView({ block: "nearest" });
      const r = b.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const seen = r.top >= s.top - 0.5 && r.bottom <= s.bottom + 0.5 && b.contains(hit);
      if (!seen) out.push(b.textContent);
    }
    stage.scrollTop = 0;
    return out;
  },
};

export type HostPage = typeof hostPage;

(window as unknown as { hostPage: HostPage }).hostPage = hostPage;
