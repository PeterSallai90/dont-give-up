import { readFileSync } from "node:fs";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { introFlow } from "../src/game/intro-flow";
import { createPixiView, storyBackdrop } from "../src/game/pixi-view";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import {
  CONTINUE_GUARD_MS,
  StoryViewModel,
  type StoryFlow,
  type StoryViewState,
  type TriggerContext,
} from "../src/game/story-view";
import { createSession } from "../src/minigames/session";
import { MemoryStorage } from "../src/platform/storage";
import { BANDS, type Band } from "../src/story/bands";
import { optionLabel } from "../tools/art/scene-metrics";
import { resultsOf, type SceneResults } from "./helpers/results";
import { stubHost, stubInput, stubMode, stubModule, stubRegistry } from "./helpers/minigame-stubs";
import { storyJson } from "./helpers/story-day1";

// #89 AC 2 to 6 and 14: the patch result on its way from ink to the picture request, with the real
// story, SaveFlow, introFlow and StoryViewModel.

const INK = readFileSync("story/en/main.ink", "utf8").replace(/\r\n/gu, "\n");
const KEY = "results";
const IDS = { en: "en-build", hu: "hu-build" };

const deps = (storage: MemoryStorage): SaveFlowDeps => ({
  store: new SaveStore({ storage, key: KEY, buildIds: IDS }),
  loadStory: (lang) => Promise.resolve(storyJson(lang)),
});

/** A walk through several days takes longer than the default 5 s. */
vi.setConfig({ testTimeout: 30_000 });

const tick = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
};

interface Game {
  vm: StoryViewModel;
  states: StoryViewState[];
  storage: MemoryStorage;
  flow: StoryFlow;
  /** The open minigame; undefined with the silent fallback. */
  trigger: () => TriggerContext | undefined;
  /** Accepts the open minigame with a band and waits for the next step. */
  submit(band: Band): Promise<void>;
  /** One input: closes a card, continues a line or picks the first wanted option. */
  advance(wanted: readonly string[]): Promise<boolean>;
  /** Plays until the predicate holds, or a trigger or the end stops it. */
  play(wanted: readonly string[], done?: (s: StoryViewState) => boolean): Promise<void>;
}

function view(storage: MemoryStorage, flow: StoryFlow, silent = false): Game {
  const states: StoryViewState[] = [];
  const clock = { t: 0 };
  let open: TriggerContext | undefined;
  const vm = new StoryViewModel({
    onChange: (s) => states.push(s),
    now: () => clock.t,
    logError: (e) => {
      throw e;
    },
    ...(silent ? {} : { onTrigger: (ctx: TriggerContext) => (open = ctx) }),
  });
  const past = (): void => {
    clock.t += CONTINUE_GUARD_MS + 1;
  };
  const game: Game = {
    vm,
    states,
    storage,
    flow,
    trigger: () => open,
    async submit(band) {
      const ctx = open;
      if (!ctx) throw new Error("no open minigame");
      open = undefined;
      expect(await ctx.submit(band)).toBe(true);
      await tick();
    },
    async advance(wanted) {
      const s = vm.state;
      past();
      if (s.card) vm.closeCard();
      else if (s.screen.kind === "line") vm.continue();
      else if (s.screen.kind === "choice") {
        const options = s.screen.options;
        const hit = wanted
          .map((knot) => options.find((o) => o.text === optionLabel(INK, knot)))
          .find((o) => o !== undefined);
        vm.pick((hit ?? options[options.length - 1] ?? { index: 0 }).index);
      } else return false;
      await tick();
      return true;
    },
    async play(wanted, done) {
      for (let i = 0; i < 400; i++) {
        if (done?.(vm.state)) return;
        if (!(await game.advance(wanted))) return;
      }
      throw new Error("the story did not stop");
    },
  };
  return game;
}

/** A new game as main.ts builds it: SaveFlow inside introFlow (the intro is over at once). */
async function newGame(silent = false, storage = new MemoryStorage()): Promise<Game> {
  const save = await SaveFlow.newGame(deps(storage), "en", "easy");
  const flow = introFlow(save, undefined, () => Promise.resolve(), {
    restore: () => undefined,
    leave: () => undefined,
  });
  const game = view(storage, flow, silent);
  game.vm.attach(flow);
  await tick();
  return game;
}

async function reload(storage: MemoryStorage): Promise<Game> {
  const boot = await SaveFlow.boot(deps(storage));
  if (boot.kind !== "resume") throw new Error("expected a resume");
  const game = view(storage, boot.flow);
  game.vm.attach(boot.flow, boot.step);
  await tick();
  return game;
}

/** Explore, then Patch as the only pick of day 1 (hope is steady before and after). */
const EXPLORE_PATCH = ["explore", "patch"];
const atRound = async (): Promise<Game> => {
  const g = await newGame();
  await g.play(EXPLORE_PATCH);
  expect(g.trigger()?.id).toBe("patch");
  return g;
};

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("AC 2: the patch is in the state of the first patch_band line", () => {
  it.each(BANDS)("%s: none before the accept, then from the first line on", async (band) => {
    const g = await atRound();
    expect(g.states.filter((s) => resultsOf(s) !== undefined)).toEqual([]);
    const before = g.states.length;
    await g.submit(band);
    const after = g.states.slice(before).filter((s) => s.screen.kind !== "trigger");
    expect(g.vm.state.screen.kind).toBe("line");
    expect(after.map(resultsOf)).toEqual(after.map(() => ({ patch: band })));
  });

  it("the silent D26 fallback gives the fair patch in the same way", async () => {
    const g = await newGame(true);
    await g.play(EXPLORE_PATCH, (s) => resultsOf(s) !== undefined);
    expect(resultsOf(g.vm.state)).toEqual({ patch: "fair" });
    expect(g.vm.state.screen.kind).toBe("line");
    expect(g.vm.state.scene).toBe("cabin");
    const first = g.states.findIndex((s) => resultsOf(s) !== undefined);
    expect(g.states[first]?.screen).toEqual(g.vm.state.screen);
  });

  it("Continue is not blocked on the patch line", async () => {
    const g = await atRound();
    await g.submit("good");
    const line = g.vm.state.screen;
    expect(g.vm.state.busy).toBe(false);
    expect(resultsOf(g.vm.state)).toEqual({ patch: "good" });
    await g.advance([]);
    expect(g.vm.state.screen).not.toEqual(line);
  });

  it("the patch stays when the tutorial card after the line opens and closes", async () => {
    const g = await atRound();
    await g.submit("good");
    await g.play([], (s) => s.card !== undefined);
    expect(g.vm.state.card).toEqual({ key: "tutorial.hint.band_result" });
    expect(resultsOf(g.vm.state)).toEqual({ patch: "good" });
    await g.advance([]);
    expect(g.vm.state.card).toBeUndefined();
    expect(resultsOf(g.vm.state)).toEqual({ patch: "good" });
  });

  it("introFlow forwards the result of the flow it wraps, read when asked", () => {
    const held: { results?: SceneResults } = {};
    const base = {
      scene: undefined,
      next: () => Promise.reject(new Error("unused")),
      choose: () => Promise.resolve(),
      accept: () => Promise.reject(new Error("unused")),
      get results() {
        return held.results;
      },
    } as unknown as StoryFlow;
    const wrapped = introFlow(base, undefined, () => Promise.resolve(), {
      restore: () => undefined,
      leave: () => undefined,
    });
    expect(wrapped).not.toBe(base);
    expect(resultsOf(wrapped)).toBeUndefined();
    held.results = { patch: "poor" };
    expect(resultsOf(wrapped)).toEqual({ patch: "poor" });
  });

  it("the state's result reaches the picture request (storyBackdrop and PixiView)", async () => {
    const wants: unknown[][] = [];
    const pixi = createPixiView<unknown>({
      app: { stage: { visible: true }, render: () => undefined },
      display: {
        want: (...a: unknown[]) => {
          wants.push(a);
          return Promise.resolve();
        },
        preload: () => Promise.resolve(),
        reset: () => undefined,
        showsOwn: () => Promise.resolve(true),
        keepPrevious: () => undefined,
      },
      createIntroStage: () => {
        throw new Error("unused");
      },
    });
    const state = {
      screen: { kind: "line" as const, text: "x" },
      scene: "cabin",
      band: "steady" as const,
      results: { patch: "fair" as const },
    };
    storyBackdrop(Promise.resolve(pixi), state, "hu");
    await tick();
    expect(wants).toEqual([["cabin", "hu", { band: "steady", results: { patch: "fair" } }]]);
  });
});

describe("AC 3: a band seen in the round changes nothing until Continue accepts it", () => {
  it("Easy: see good, Retry, see poor, Continue gives the poor patch only", async () => {
    const g = await atRound();
    const ctx = g.trigger() as TriggerContext;
    const module = stubModule();
    const accepted: Band[] = [];
    let done: Promise<boolean> | undefined;
    const session = createSession({
      id: "patch",
      input: stubInput("patch"),
      registry: stubRegistry({ patch: module }),
      modeSource: stubMode("easy"),
      host: stubHost(),
      complete: (band) => {
        accepted.push(band);
        done = ctx.submit(band);
      },
    });
    const round = async (n: number, band: Band): Promise<void> => {
      module.rounds[n]?.ready();
      module.rounds[n]?.resolve({ band });
      await tick();
      expect(session.shownBand).toBe(band);
    };
    await round(0, "good");
    expect(resultsOf(g.vm.state)).toBeUndefined();
    expect(session.act("retry")).toBe(true);
    await tick();
    expect(resultsOf(g.vm.state)).toBeUndefined();
    await round(1, "poor");
    expect(g.states.filter((s) => resultsOf(s) !== undefined)).toEqual([]);
    expect(session.act("continue")).toBe(true);
    expect(await done).toBe(true);
    expect(accepted).toEqual(["poor"]);
    expect(resultsOf(g.vm.state)).toEqual({ patch: "poor" });
  });
});

describe("AC 4: hope and patch change in one step", () => {
  it.each(["good", "poor"] as const)("%s: no state has one without the other", async (band) => {
    // Stay: hope 1, the stove gives 2 (low), the patch gives 3 (steady).
    const g = await newGame();
    await g.play(["stay", "fire", "patch"]);
    expect(g.trigger()?.id).toBe("fire");
    await g.submit("good");
    await g.play(["patch"]);
    expect(g.trigger()?.id).toBe("patch");
    expect(g.vm.state.band).toBe("low");
    const before = g.states.length;
    await g.submit(band);
    for (const s of g.states.slice(before)) {
      expect([s.band, resultsOf(s)?.patch]).toEqual(
        s.band === "low" ? ["low", undefined] : ["steady", band],
      );
      expect(fireOf(s)).toBe("good");
    }
    expect(g.vm.state.band).toBe("steady");
    expect(resultsOf(g.vm.state)).toEqual({ patch: band, fire: "good" });
  });
});

describe("AC 5: the same patch after leaving the cabin and coming back", () => {
  it("loft, forage, trunk walk and nights keep it to the end", async () => {
    const g = await atRound();
    await g.submit("good");
    const from = g.states.length;
    await g.play(["loft", "forage", "trunk_walk", "one_more_day", "rest_play"]);
    const later = g.states.slice(from);
    const scenes = new Set(later.map((s) => s.scene));
    for (const scene of ["cabin", "cabin_loft", "wood_clearing", "cart_camp"])
      expect(scenes, scene).toContain(scene);
    expect(later.filter((s) => resultsOf(s)?.patch !== "good")).toEqual([]);
  });
});

describe("AC 6 and 14: reload and New game", () => {
  const nextChoice = async (g: Game): Promise<void> =>
    g.play([], (s) => s.screen.kind === "choice" && !s.card);

  it.each(BANDS)("%s: a reload at a later stop has it from the first state", async (band) => {
    const g = await atRound();
    await g.submit(band);
    await nextChoice(g);
    const back = await reload(g.storage);
    expect(resultsOf(back.vm.state)).toEqual({ patch: band });
    const pictured = back.states.filter((s) => s.scene !== undefined);
    expect(pictured.length).toBeGreaterThan(0);
    expect(pictured.map(resultsOf)).toEqual(pictured.map(() => ({ patch: band })));
  });

  it("a reload during the lead-in or the round: the hole is open", async () => {
    const g = await atRound();
    const back = await reload(g.storage);
    expect(back.trigger()?.id).toBe("patch");
    expect(back.states.filter((s) => resultsOf(s) !== undefined)).toEqual([]);
    await back.submit("fair");
    expect(resultsOf(back.vm.state)).toEqual({ patch: "fair" });
  });

  it.each(BANDS)(
    "AC 14: %s, a reload during the patch_band lines opens at the next choice, patched",
    async (band) => {
      const g = await atRound();
      await g.submit(band);
      expect(g.vm.state.screen.kind).toBe("line");
      expect(resultsOf(g.vm.state)).toEqual({ patch: band });
      const back = await reload(g.storage);
      expect(back.trigger()).toBeUndefined();
      expect(back.states.filter((x) => x.screen.kind === "line" || x.card)).toEqual([]);
      const pictured = back.states.filter((x) => x.scene !== undefined);
      expect(pictured.length).toBeGreaterThan(0);
      expect(pictured.map(resultsOf)).toEqual(pictured.map(() => ({ patch: band })));
      const options = (x: StoryViewState): string[] => {
        if (x.screen.kind !== "choice") throw new Error("not a choice: " + x.screen.kind);
        return x.screen.options.map((o) => o.text);
      };
      await nextChoice(g);
      expect(options(back.vm.state)).toEqual(options(g.vm.state));
    },
  );

  it("New game after a patched one: the hole is open", async () => {
    const g = await atRound();
    await g.submit("good");
    await nextChoice(g);
    const save = await SaveFlow.newGame(deps(g.storage), "en", "easy");
    const from = g.states.length;
    g.vm.attach(save);
    await tick();
    expect(resultsOf(save)).toBeUndefined();
    expect(g.states.slice(from).filter((s) => resultsOf(s) !== undefined)).toEqual([]);
  });
});

// #166 AC 2 to 6: the fire result on the same way.

/** Day 1: Stay, then the fire as the first pick. */
const STAY_FIRE = ["stay", "fire"];
const atFire = async (): Promise<Game> => {
  const g = await newGame();
  await g.play(STAY_FIRE);
  expect(g.trigger()?.id).toBe("fire");
  return g;
};
const fireOf = (x: unknown): Band | undefined => resultsOf(x)?.fire;
const toChoice = async (g: Game): Promise<void> =>
  g.play([], (s) => s.screen.kind === "choice" && !s.card);

describe("#166 AC 2 and 3: the stove is cold until the band is accepted", () => {
  it.each(BANDS)("%s: none before the accept, then from the first line on", async (band) => {
    const g = await atFire();
    expect(g.states.filter((s) => resultsOf(s) !== undefined)).toEqual([]);
    const before = g.states.length;
    await g.submit(band);
    const after = g.states.slice(before).filter((s) => s.screen.kind !== "trigger");
    expect(g.vm.state.screen.kind).toBe("line");
    expect(g.vm.state.busy, "Continue is not blocked").toBe(false);
    expect(after.map(resultsOf)).toEqual(after.map(() => ({ fire: band })));
  });

  it("the silent D26 fallback gives the small fire in the same way", async () => {
    const g = await newGame(true);
    await g.play(STAY_FIRE, (s) => fireOf(s) !== undefined);
    expect(resultsOf(g.vm.state)).toEqual({ fire: "fair" });
    expect(g.vm.state.screen.kind).toBe("line");
    expect(g.vm.state.scene).toBe("cabin");
    const first = g.states.findIndex((s) => fireOf(s) !== undefined);
    expect(g.states[first]?.screen).toEqual(g.vm.state.screen);
  });

  it("Easy: see good, Retry, see poor, Continue gives the poor fire only", async () => {
    const g = await atFire();
    const ctx = g.trigger() as TriggerContext;
    const module = stubModule();
    let done: Promise<boolean> | undefined;
    const session = createSession({
      id: "fire",
      input: stubInput("fire"),
      registry: stubRegistry({ fire: module }),
      modeSource: stubMode("easy"),
      host: stubHost(),
      complete: (band) => {
        done = ctx.submit(band);
      },
    });
    const round = async (n: number, band: Band): Promise<void> => {
      module.rounds[n]?.ready();
      module.rounds[n]?.resolve({ band });
      await tick();
      expect(session.shownBand).toBe(band);
    };
    await round(0, "good");
    expect(session.act("retry")).toBe(true);
    await tick();
    await round(1, "poor");
    expect(g.states.filter((s) => resultsOf(s) !== undefined)).toEqual([]);
    expect(session.act("continue")).toBe(true);
    expect(await done).toBe(true);
    expect(resultsOf(g.vm.state)).toEqual({ fire: "poor" });
  });
});

describe("#166 AC 4: hope and fire change in one step", () => {
  it.each(["good", "poor"] as const)("%s: no state has one without the other", async (band) => {
    // Stay: hope 1, the good patch gives 2 (low), the fire gives 3 (steady).
    const g = await newGame();
    await g.play(["stay", "patch"]);
    expect(g.trigger()?.id).toBe("patch");
    await g.submit("good");
    await g.play(["fire"]);
    expect(g.trigger()?.id).toBe("fire");
    expect(g.vm.state.band).toBe("low");
    const before = g.states.length;
    await g.submit(band);
    for (const s of g.states.slice(before))
      expect([s.band, fireOf(s)]).toEqual(s.band === "low" ? ["low", undefined] : ["steady", band]);
    expect(g.vm.state.band).toBe("steady");
    expect(resultsOf(g.vm.state)).toEqual({ patch: "good", fire: band });
  });
});

describe("#166 AC 5: the stove stays lit on every later cabin picture", () => {
  it.each(["good", "poor"] as const)("%s: loft, forage, trunk walk and nights", async (band) => {
    // Explore first: from there the walk reaches every lodge stop, the cart camp included.
    const g = await newGame();
    await g.play(["explore", "fire"]);
    expect(g.trigger()?.id).toBe("fire");
    await g.submit(band);
    const from = g.states.length;
    await g.play(["loft", "forage", "trunk_walk", "one_more_day", "rest_play"]);
    const later = g.states.slice(from);
    const scenes = new Set(later.map((s) => s.scene));
    for (const scene of ["cabin", "cabin_loft", "wood_clearing", "cart_camp"])
      expect(scenes, scene).toContain(scene);
    expect(later.filter((s) => fireOf(s) !== band)).toEqual([]);
  });
});

describe("#166 AC 6: reload and New game", () => {
  it.each(BANDS)("%s: a reload at a later stop is lit from the first state", async (band) => {
    const g = await atFire();
    await g.submit(band);
    await toChoice(g);
    const back = await reload(g.storage);
    const pictured = back.states.filter((s) => s.scene !== undefined);
    expect(pictured.length).toBeGreaterThan(0);
    expect(pictured.map(fireOf)).toEqual(pictured.map(() => band));
  });

  it("a reload during the lead-in or the round: the stove is cold", async () => {
    const g = await atFire();
    const back = await reload(g.storage);
    expect(back.trigger()?.id).toBe("fire");
    expect(back.states.filter((s) => resultsOf(s) !== undefined)).toEqual([]);
    await back.submit("good");
    expect(resultsOf(back.vm.state)).toEqual({ fire: "good" });
  });

  it.each(BANDS)(
    "%s: a reload during the fire_band lines opens at the next choice, lit",
    async (band) => {
      const g = await atFire();
      await g.submit(band);
      expect(g.vm.state.screen.kind).toBe("line");
      const back = await reload(g.storage);
      expect(back.trigger(), "the round does not start again").toBeUndefined();
      expect(back.states.filter((x) => x.screen.kind === "line" || x.card)).toEqual([]);
      const pictured = back.states.filter((x) => x.scene !== undefined);
      expect(pictured.length).toBeGreaterThan(0);
      expect(pictured.map(fireOf), "never the cold stove").toEqual(pictured.map(() => band));
    },
  );

  it("New game after a lit one: the stove is cold", async () => {
    const g = await atFire();
    await g.submit("good");
    await toChoice(g);
    expect(fireOf(g.vm.state)).toBe("good");
    const save = await SaveFlow.newGame(deps(g.storage), "en", "easy");
    const from = g.states.length;
    g.vm.attach(save);
    await tick();
    expect(resultsOf(save)).toBeUndefined();
    expect(g.states.slice(from).filter((s) => resultsOf(s) !== undefined)).toEqual([]);
  });
});
