import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { introFlow } from "../src/game/intro-flow";
import { MinigameHandoff } from "../src/game/minigame-handoff";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import {
  CONTINUE_GUARD_MS,
  StoryViewModel,
  type StoryFlow,
  type TriggerContext,
} from "../src/game/story-view";
import { materialOf } from "../src/minigames/patch/values";
import type { MinigameInput } from "../src/minigames/types";
import { MemoryStorage } from "../src/platform/storage";
import { StoryRunner } from "../src/story/runner";
import { optionLabel } from "../tools/art/scene-metrics";
import { stubHost, stubMode, stubModule, stubRegistry } from "./helpers/minigame-stubs";
import { storyJson } from "./helpers/story-day1";
import { flush, step, viewRig } from "./helpers/story-view-rig";

// #165 AC 7: `trunk` on its way from ink to the module input. The module side is part B.

type WithTrunk = { readonly trunk?: boolean | undefined };
const trunkOf = (x: unknown): boolean | undefined => (x as WithTrunk).trunk;

const INK = readFileSync("story/en/main.ink", "utf8").replace(/\r\n/gu, "\n");
const deps = (storage: MemoryStorage): SaveFlowDeps => ({
  store: new SaveStore({ storage, key: "trunk", buildIds: { en: "en-build", hu: "hu-build" } }),
  loadStory: (lang) => Promise.resolve(storyJson(lang)),
});

vi.setConfig({ testTimeout: 30_000 });

const tick = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

/** A getVariable that fails or lies for `trunk` only. */
function breakTrunk(read: () => unknown): void {
  const real = StoryRunner.prototype.getVariable;
  vi.spyOn(StoryRunner.prototype, "getVariable").mockImplementation(function (
    this: StoryRunner,
    name: string,
  ) {
    return name === "trunk" ? read() : real.call(this, name);
  });
}

describe("#165 AC 7: the material follows trunk", () => {
  it("false is the sack over the mat, true the tarp", () => {
    expect(materialOf({ trunk: false })).toBe("sack");
    expect(materialOf({ trunk: true })).toBe("tarp");
  });
  it("a missing or odd value is the tarp", () => {
    expect(materialOf({})).toBe("tarp");
    expect(materialOf({ look: "worn" })).toBe("tarp");
    expect(materialOf({ trunk: "false" })).toBe("tarp");
    expect(materialOf({ trunk: 0 })).toBe("tarp");
  });
});

describe("#165 AC 7: SaveFlow.trunk reads the story", () => {
  it("false in a new game", async () => {
    const flow = await SaveFlow.newGame(deps(new MemoryStorage()), "en", "easy");
    expect(trunkOf(flow)).toBe(false);
  });
  it("undefined when the read throws", async () => {
    const flow = await SaveFlow.newGame(deps(new MemoryStorage()), "en", "easy");
    breakTrunk(() => {
      throw new Error("no trunk");
    });
    expect("trunk" in flow).toBe(true);
    expect(trunkOf(flow)).toBeUndefined();
  });
  it.each(["yes", 1, undefined, null])("undefined when the value is %s", async (value) => {
    const flow = await SaveFlow.newGame(deps(new MemoryStorage()), "en", "easy");
    breakTrunk(() => value);
    expect("trunk" in flow).toBe(true);
    expect(trunkOf(flow)).toBeUndefined();
  });
});

describe("#165 AC 7: the trigger context has the trunk of the moment the trigger runs", () => {
  const trig = step(["Lead."], { minigame: "patch", checkpoint: "{}" });
  async function contextFor(set: (flow: object) => () => void): Promise<TriggerContext> {
    let ctx: TriggerContext | undefined;
    const r = viewRig({ onTrigger: (c) => (ctx = c) });
    const change = set(r.flow);
    r.flow.script.push(trig);
    r.vm.attach(r.flow);
    await flush();
    change();
    await r.go();
    if (!ctx) throw new Error("no trigger");
    return ctx;
  }
  it.each([true, false])("%s, read at the trigger and not at attach", async (value) => {
    const ctx = await contextFor((flow) => {
      let held = !value;
      Object.defineProperty(flow, "trunk", { get: () => held, configurable: true });
      return () => (held = value);
    });
    expect(trunkOf(ctx)).toBe(value);
  });
  it("a flow without it gives none", async () => {
    const ctx = await contextFor(() => () => undefined);
    expect(trunkOf(ctx)).toBeUndefined();
  });
  it("introFlow forwards it, read when asked", () => {
    let held: boolean | undefined;
    const base = {
      scene: undefined,
      next: () => Promise.reject(new Error("unused")),
      choose: () => Promise.resolve(),
      accept: () => Promise.reject(new Error("unused")),
      get trunk() {
        return held;
      },
    } as unknown as StoryFlow;
    const wrapped = introFlow(base, undefined, () => Promise.resolve(), {
      restore: () => undefined,
      leave: () => undefined,
    });
    expect(wrapped).not.toBe(base);
    expect(trunkOf(wrapped)).toBeUndefined();
    held = false;
    expect(trunkOf(wrapped)).toBe(false);
    held = true;
    expect(trunkOf(wrapped)).toBe(true);
  });
});

interface Game {
  module: ReturnType<typeof stubModule>;
  handoff: MinigameHandoff;
  vm: StoryViewModel;
  until(id: string, wanted: readonly string[]): Promise<void>;
  finish(): Promise<void>;
  params(): MinigameInput["params"] | undefined;
}

/** The game as main.ts wires it, with a stub module for both rounds. */
function game(): Game {
  const module = stubModule();
  const handoff = new MinigameHandoff({
    registry: stubRegistry({ patch: module, fire: module }),
    modeSource: stubMode("easy"),
    host: () => stubHost(),
    onChange: () => undefined,
  });
  const clock = { t: 0 };
  const vm = new StoryViewModel({
    onChange: () => undefined,
    onTrigger: handoff.onTrigger,
    now: () => clock.t,
    logError: (e) => {
      throw e;
    },
  });
  /** Plays, picking the wanted knots first, until a round of `id` starts. */
  async function until(id: string, wanted: readonly string[]): Promise<void> {
    for (let i = 0; i < 400; i++) {
      const s = vm.state;
      if (s.screen.kind === "trigger" && s.screen.id === id) return;
      clock.t += CONTINUE_GUARD_MS + 1;
      if (s.card) vm.closeCard();
      else if (s.screen.kind === "line") vm.continue();
      else if (s.screen.kind === "choice") {
        const options = s.screen.options;
        const hit = wanted
          .map((knot) => options.find((o) => o.text === optionLabel(INK, knot)))
          .find((o) => o !== undefined);
        vm.pick((hit ?? options[options.length - 1] ?? { index: 0 }).index);
      } else throw new Error("stuck on " + s.screen.kind);
      await tick();
    }
    throw new Error("no " + id + " round");
  }
  async function finish(): Promise<void> {
    module.rounds.at(-1)?.ready();
    module.rounds.at(-1)?.resolve({ band: "good" });
    await tick();
    handoff.act("continue");
    await tick();
  }
  const params = (): MinigameInput["params"] | undefined => module.rounds.at(-1)?.input.params;
  return { module, handoff, vm, until, finish, params };
}

async function newGame(storage: MemoryStorage): Promise<Game> {
  const save = await SaveFlow.newGame(deps(storage), "en", "easy");
  const flow = introFlow(save, undefined, () => Promise.resolve(), {
    restore: () => undefined,
    leave: () => undefined,
  });
  const g = game();
  g.vm.attach(flow);
  await tick();
  return g;
}

async function toPatch(stay: boolean, storage = new MemoryStorage()): Promise<Game> {
  const g = await newGame(storage);
  if (stay) {
    await g.until("fire", ["stay", "fire"]);
    await g.finish();
    await g.until("patch", ["patch"]);
  } else await g.until("patch", ["explore", "patch"]);
  return g;
}

describe("#165 AC 7: the input of the patch round, with the real story", () => {
  it.each([
    ["Stay", true],
    ["Explore", false],
  ] as const)("%s: trunk %s, the same on Retry", async (_name, trunk) => {
    const g = await toPatch(trunk);
    expect(g.params()).toStrictEqual({ look: expect.any(String), trunk });
    const rounds = g.module.calls;
    g.module.rounds.at(-1)?.ready();
    g.module.rounds.at(-1)?.resolve({ band: "poor" });
    await tick();
    g.handoff.act("retry");
    await tick();
    expect(g.module.calls).toBe(rounds + 1);
    expect(g.params()).toStrictEqual({ look: expect.any(String), trunk });
  });

  it.each([
    ["Stay", true],
    ["Explore", false],
  ] as const)("%s: the same after a reload at the round", async (_name, trunk) => {
    const storage = new MemoryStorage();
    await toPatch(trunk, storage);
    const boot = await SaveFlow.boot(deps(storage));
    if (boot.kind !== "resume") throw new Error("expected a resume");
    const g = game();
    g.vm.attach(boot.flow, boot.step);
    await tick();
    expect(g.module.calls).toBe(1);
    expect(g.params()).toStrictEqual({ look: expect.any(String), trunk });
  });

  it("the value cannot be read: trunk is left out and the round still runs", async () => {
    breakTrunk(() => {
      throw new Error("no trunk");
    });
    const g = await toPatch(false);
    expect(g.module.calls).toBe(1);
    expect(g.params()).toStrictEqual({ look: expect.any(String) });
    expect(materialOf(g.params() ?? {})).toBe("tarp");
  });
});
