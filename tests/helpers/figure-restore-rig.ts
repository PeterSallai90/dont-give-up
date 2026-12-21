/* eslint-disable @typescript-eslint/no-explicit-any */
// #108: plays the real story through the real SaveFlow and StoryViewModel, once without a break and
// then again from every save the first play wrote (choice, trigger and post-pick saves), so a test
// can compare what the restored game shows with what the uninterrupted one showed at that stop.
import { SaveFlow, type SaveFlowDeps } from "../../src/game/save-flow";
import { SaveStore } from "../../src/game/save-store";
import { StoryViewModel, type TriggerContext } from "../../src/game/story-view";
import { MemoryStorage } from "../../src/platform/storage";
import type { Band } from "../../src/story/bands";
import type { StoryStep } from "../../src/story/runner";
import { storyJson, type Move } from "./story-day1";

export type Lang = "en" | "hu";
export const KEY = "dontgiveup.save.1:/dont-give-up/";
export const IDS = { en: "en-build", hu: "hu-build" };

/** What one settled screen shows: the screen kind, the place and who stands in the picture. */
export interface Seen {
  kind: string;
  scene: string | undefined;
  figures: { cast: string[]; look: string } | null;
  text: string;
}
export interface Save {
  kind: "choice" | "trigger" | "post-pick";
  raw: string;
  /** How many moves of the plan were used when the save was written. */
  used: number;
  /** The index in the trace of the screen the save belongs to (the first one after a pick). */
  mark: number;
  /** The cast on screen at the stop (for a post-pick save: at the choice before the pick). */
  figures: Seen["figures"];
  /** flow.held at the stop (choice and trigger only). */
  held: unknown;
}
export interface Run {
  trace: Seen[];
  saves: Save[];
  errors: unknown[];
}

/** Only promises are pending (the store is in memory): no timer hop is needed. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 300; i++) await Promise.resolve();
};

export async function playStory(
  lang: Lang,
  moves: Move[],
  from?: { raw: string; used: number },
): Promise<Run> {
  const storage = new MemoryStorage();
  const store = new SaveStore({ storage, key: KEY, buildIds: IDS, now: () => new Date(0) });
  const deps: SaveFlowDeps = { store, loadStory: () => Promise.resolve(storyJson(lang)) };
  let flow: SaveFlow;
  let first: StoryStep | undefined;
  if (from) {
    await storage.set(KEY, from.raw);
    const boot = await SaveFlow.boot(deps);
    if (boot.kind !== "resume") throw new Error("the save did not resume");
    flow = boot.flow;
    first = boot.step;
  } else {
    flow = await SaveFlow.newGame(deps, lang, "normal");
  }
  let used = from?.used ?? 0;
  const trace: Seen[] = [];
  const saves: Save[] = [];
  const errors: unknown[] = [];
  const clock = { t: 10_000 };
  let ctx: TriggerContext | undefined;
  let lastFigures: Seen["figures"] = null;
  const wrapped = {
    get scene() {
      return flow.scene;
    },
    get held() {
      return (flow as any).held;
    },
    next: () => flow.next(),
    accept: (band: Band) => flow.accept(band),
    choose: async (index: number) => {
      await flow.choose(index);
      const raw = await storage.get(KEY);
      if (raw !== null) {
        saves.push({
          kind: "post-pick",
          raw,
          used,
          mark: trace.length,
          figures: lastFigures,
          held: undefined,
        });
      }
    },
  };
  const vm = new StoryViewModel({
    onChange: (s) => {
      if (s.busy || s.card || s.screen.kind === "blank") return;
      const text = "text" in s.screen && typeof s.screen.text === "string" ? s.screen.text : "";
      const figures = s.figures ? { cast: [...s.figures.cast], look: s.figures.look } : null;
      const seen: Seen = { kind: s.screen.kind, scene: s.scene, figures, text };
      const last = trace[trace.length - 1];
      if (last && JSON.stringify(last) === JSON.stringify(seen)) return;
      trace.push(seen);
    },
    onTrigger: (c) => {
      ctx = c;
    },
    now: () => clock.t,
    logError: (e) => errors.push(e),
  });
  vm.attach(wrapped as any, first);
  for (let i = 0; i < 600; i++) {
    await settle();
    const s = vm.state;
    if (s.busy) continue;
    if (s.card) {
      clock.t += 300;
      vm.closeCard();
      continue;
    }
    const kind = s.screen.kind;
    if (kind === "end") break;
    if (kind === "line") {
      clock.t += 300;
      vm.continue();
      continue;
    }
    const figures = s.figures ? { cast: [...s.figures.cast], look: s.figures.look } : null;
    if (kind === "choice") {
      lastFigures = figures;
      const raw = await storage.get(KEY);
      if (raw !== null) {
        const held = (flow as any).held;
        saves.push({ kind: "choice", raw, used, mark: trace.length - 1, figures, held });
      }
      const move = moves[used++];
      if (!move || !("choose" in move)) throw new Error("the plan has no pick for move " + used);
      clock.t += 300;
      vm.pick(move.choose);
      continue;
    }
    if (kind === "trigger" && ctx) {
      const raw = await storage.get(KEY);
      if (raw !== null) {
        const held = (flow as any).held;
        saves.push({ kind: "trigger", raw, used, mark: trace.length - 1, figures, held });
      }
      const move = moves[used++];
      if (!move || !("band" in move)) throw new Error("the plan has no band for move " + used);
      const c = ctx;
      ctx = undefined;
      await c.submit(move.band);
    }
  }
  vm.detach();
  return { trace, saves, errors };
}
