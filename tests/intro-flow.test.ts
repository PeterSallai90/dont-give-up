import { describe, expect, it, vi } from "vitest";
import { SaveFlow } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { StoryViewModel, type StoryFlow, type StoryViewState } from "../src/game/story-view";
import { MemoryStorage } from "../src/platform/storage";
import type { StoryStep } from "../src/story/runner";
import { inkIntroLines, LANGS, mod, type Lang } from "./helpers/intro-api";
import { storyJson } from "./helpers/story-day1";
import { deferred, FakeFlow, flush, line, step } from "./helpers/story-view-rig";

// Issue #19 AC 1 (edges), AC 5, AC 6 and AC 11: the wrapper between the save flow and the story
// view, with the real StoryRunner, SaveFlow and StoryViewModel.

type PlayIntro = (lines: readonly string[]) => Promise<void>;
const api = (): Promise<{
  introFlow(
    flow: StoryFlow,
    resumed: StoryStep | undefined,
    play: PlayIntro,
    opening: { restore(): void; leave(): void },
  ): StoryFlow;
}> => mod("src/game/intro-flow.ts", ["introFlow"]);

/** The hook of picture 5 (addendum 2); what it does is tested in intro-opening-flow.test.ts. */
const noOpening = {
  restore: (): void => undefined,
  leave: (): void => undefined,
};
const KEY = "intro";
const IDS = { en: "en-build", hu: "hu-build" };

async function fresh(lang: Lang): Promise<{ flow: SaveFlow; storage: MemoryStorage }> {
  const storage = new MemoryStorage();
  const store = new SaveStore({ storage, key: KEY, buildIds: IDS });
  const json = storyJson(lang);
  const flow = await SaveFlow.newGame(
    { store, loadStory: () => Promise.resolve(json) },
    lang,
    "normal",
  );
  return { flow, storage };
}

/** Plays the story through a view-model: texts and scenes of the lines until the first choice. */
async function playToChoice(flow: StoryFlow): Promise<{
  texts: string[];
  scenes: (string | undefined)[];
  vm: StoryViewModel;
  states: StoryViewState[];
}> {
  const states: StoryViewState[] = [];
  const clock = { t: 0 };
  const vm = new StoryViewModel({
    onChange: (s) => states.push(s),
    now: () => clock.t,
    logError: () => undefined,
  });
  vm.attach(flow);
  const texts: string[] = [];
  const scenes: (string | undefined)[] = [];
  for (let i = 0; i < 60; i++) {
    await flush();
    const s = vm.state;
    if (s.card) vm.closeCard();
    else if (s.screen.kind === "line") {
      texts.push(s.screen.text);
      scenes.push(s.scene);
      clock.t += 300;
      vm.continue();
    } else if (s.screen.kind === "choice") break;
  }
  await flush();
  return { texts, scenes, vm, states };
}

describe("sanity: the rig reads the real first step (passes before the wrapper exists)", () => {
  for (const lang of LANGS) {
    it(`${lang}: the unwrapped first step has the intro tag, more than five lines and choices, and autosaves`, async () => {
      const { flow, storage } = await fresh(lang);
      const s = await flow.next();
      expect(s.lines.filter((l) => l.text !== "").length).toBeGreaterThan(5);
      expect(s.lines[0]?.tags).toContain("cutscene: intro_crash");
      expect(s.choices.length).toBeGreaterThan(0);
      expect(await storage.get(KEY)).not.toBeNull();
    });
  }
});

describe("AC 5: a fresh game plays the intro, then line 5 and the cart lines follow", () => {
  for (const lang of LANGS) {
    it(`${lang}: play gets the five lines; the view then starts at line 5 over cart_camp, then the cart lines, then P0-1`, async () => {
      const { introFlow } = await api();
      const ink = inkIntroLines(lang).map((l) => l.text);
      const plain = await playToChoice((await fresh(lang)).flow);
      const play = vi.fn<PlayIntro>(() => Promise.resolve());
      const { flow } = await fresh(lang);
      const out = await playToChoice(introFlow(flow, undefined, play, noOpening));
      expect(play).toHaveBeenCalledTimes(1);
      expect(play.mock.calls[0]?.[0]).toEqual(ink);
      expect(out.texts[0]).toBe(ink[4]);
      expect(out.texts).toEqual(plain.texts.slice(4));
      expect(out.scenes[0]).toBe("cart_camp");
      // the exception is real: without the intro, line 5 sits over wood_road
      expect(plain.scenes[4]).toBe("wood_road");
      expect(out.vm.state.screen.kind).toBe("choice");
    });
  }

  it("the autosave is written before the intro is shown", async () => {
    const { introFlow } = await api();
    const { flow, storage } = await fresh("en");
    let savedWhenPlayed: string | null | undefined;
    const wrapped = introFlow(
      flow,
      undefined,
      async () => {
        savedWhenPlayed = await storage.get(KEY);
      },
      noOpening,
    );
    await wrapped.next();
    expect(savedWhenPlayed).not.toBeNull();
    expect(savedWhenPlayed).not.toBeUndefined();
  });

  it("the flow's scene (the save header) stays the scene of the real step", async () => {
    const { introFlow } = await api();
    const raw = await fresh("en");
    await raw.flow.next();
    const { flow } = await fresh("en");
    const wrapped = introFlow(flow, undefined, () => Promise.resolve(), noOpening);
    await wrapped.next();
    expect(wrapped.scene).toBe(raw.flow.scene);
    expect(wrapped.scene).toBe("cart_camp");
  });

  it("ink state and save are identical after a full play and after a skip", async () => {
    const { introFlow } = await api();
    const { startIntro } = await import("../src/game/intro-session");
    const run = async (
      how: "play" | "skip",
    ): Promise<{ saved: string | null; first: StoryStep; beats: number[] }> => {
      const { flow, storage } = await fresh("en");
      const beats: number[] = [];
      let t = 0;
      let tick: ((dt: number) => void) | undefined;
      let session: ReturnType<typeof startIntro> | undefined;
      let over = false;
      const play: PlayIntro = (lines) => {
        const deps = {
          lines,
          lang: "en",
          motion: true,
          startPaused: false,
          now: () => t,
          pictures: new Promise(() => undefined),
          clock: {
            start: (f: (dt: number) => void) => (tick = f),
            stop: () => (tick = undefined),
          },
          onChange: (s: { beat: number }) => beats.push(s.beat),
          handOver: () => undefined,
        };
        session = startIntro<string>(deps as never);
        void session.done.then(() => (over = true));
        return session.done;
      };
      const wrapped = introFlow(flow, undefined, play, noOpening);
      const pending = wrapped.next();
      await flush();
      const drive = (dt: number): void => {
        t += dt;
        tick?.(dt);
      };
      drive(300);
      if (how === "skip") session?.skip();
      for (let i = 0; i < 2000 && !over; i++) {
        drive(100);
        await flush();
      }
      expect(over).toBe(true);
      const first = await pending;
      await wrapped.choose(first.choices[0]?.index ?? 0);
      await wrapped.next();
      return { saved: await storage.get(KEY), first, beats };
    };
    // Only the clock of the date is frozen: inkjs derives its story seed from new Date().
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-03-01T10:00:00Z") });
    try {
      const played = await run("play");
      const skipped = await run("skip");
      expect(Math.max(...played.beats)).toBe(5);
      expect(Math.max(...skipped.beats)).toBeLessThan(5);
      expect(played.saved).not.toBeNull();
      expect(played.saved).toBe(skipped.saved);
      expect(played.first).toEqual(skipped.first);
    } finally {
      vi.useRealTimers();
    }
  });

  it("only the first next() can play the intro; choices, ended and minigame pass through", async () => {
    const { introFlow } = await api();
    const fake = new FakeFlow();
    const intro = step(
      [
        line("L1", "scene: wood_road", "cutscene: intro_crash"),
        line("L2"),
        line("L3"),
        line("L4"),
        line("L5"),
        line("L6", "scene: cart_camp"),
      ],
      { choices: [{ index: 0, text: "A" }] },
    );
    const later = step(["M1"], { minigame: "fire", checkpoint: "{}" });
    fake.script.push(intro, later, step(["bye"], { ended: true }));
    const play = vi.fn<PlayIntro>(() => Promise.resolve());
    const wrapped = introFlow(fake, undefined, play, noOpening);
    const a = await wrapped.next();
    expect(a.lines.map((l) => l.text)).toEqual(["L5", "L6"]);
    expect(a.choices).toEqual([{ index: 0, text: "A" }]);
    expect(await wrapped.next()).toEqual(later);
    expect((await wrapped.next()).ended).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });
});

describe("AC 6: the intro never plays for a restored game", () => {
  it("a resumed step given: no intro, the flow is used as it is", async () => {
    const { introFlow } = await api();
    const fake = new FakeFlow();
    const resumed = step(
      [
        line("L1", "cutscene: intro_crash"),
        line("L2"),
        line("L3"),
        line("L4"),
        line("L5"),
        line("L6"),
      ],
      { choices: [{ index: 0, text: "A" }] },
    );
    const next = step(["X"]);
    fake.script.push(next);
    const play = vi.fn<PlayIntro>(() => Promise.resolve());
    const wrapped = introFlow(fake, resumed, play, noOpening);
    expect(await wrapped.next()).toEqual(next);
    expect(play).not.toHaveBeenCalled();
  });

  it("a second new game plays it again (a new wrapper), a reload with the save does not", async () => {
    const { introFlow } = await api();
    const play = vi.fn<PlayIntro>(() => Promise.resolve());
    for (let i = 0; i < 2; i++) {
      const { flow } = await fresh("en");
      await introFlow(flow, undefined, play, noOpening).next();
    }
    expect(play).toHaveBeenCalledTimes(2);
    const { flow, storage } = await fresh("en");
    const first = await flow.next();
    await storage.get(KEY);
    await introFlow(flow, first, play, noOpening)
      .next()
      .catch(() => undefined);
    expect(play).toHaveBeenCalledTimes(2);
  });
});

describe("AC 1 edges and AC 11: the story never depends on the intro", () => {
  const plainFive = (tag: string[]): StoryStep =>
    step([line("L1", ...tag), line("L2"), line("L3"), line("L4"), line("L5"), line("L6")]);

  it("an unknown cutscene id: no intro, the lines come as normal story text", async () => {
    const { introFlow } = await api();
    const fake = new FakeFlow();
    const s = plainFive(["cutscene: other"]);
    fake.script.push(s);
    const play = vi.fn<PlayIntro>(() => Promise.resolve());
    expect(await introFlow(fake, undefined, play, noOpening).next()).toEqual(s);
    expect(play).not.toHaveBeenCalled();
  });

  it("fewer than five shown lines: no intro", async () => {
    const { introFlow } = await api();
    const fake = new FakeFlow();
    const s = step([line("L1", "cutscene: intro_crash"), line("L2"), line("L3"), line("L4")]);
    fake.script.push(s);
    const play = vi.fn<PlayIntro>(() => Promise.resolve());
    expect(await introFlow(fake, undefined, play, noOpening).next()).toEqual(s);
    expect(play).not.toHaveBeenCalled();
  });

  for (const how of ["throws", "rejects"] as const) {
    it(`if play ${how} before it starts, the error is logged and the full step comes back`, async () => {
      const { introFlow } = await api();
      const fake = new FakeFlow();
      const s = plainFive(["cutscene: intro_crash"]);
      fake.script.push(s);
      const log = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")].map((x) =>
        x.mockImplementation(() => undefined),
      );
      const play: PlayIntro =
        how === "throws"
          ? () => {
              throw new Error("boom");
            }
          : () => Promise.reject(new Error("boom"));
      const out = await introFlow(fake, undefined, play, noOpening).next();
      expect(out).toEqual(s);
      expect(log.reduce((n, spy) => n + spy.mock.calls.length, 0)).toBeGreaterThan(0);
      vi.restoreAllMocks();
    });
  }

  it("the view waits while the intro plays, and a game dropped meanwhile gets no late step", async () => {
    const { introFlow } = await api();
    const { flow } = await fresh("en");
    const gate = deferred<undefined>();
    const states: StoryViewState[] = [];
    const errors: unknown[] = [];
    const vm = new StoryViewModel({
      onChange: (s) => states.push(s),
      now: () => 0,
      logError: (e) => errors.push(e),
    });
    vm.attach(introFlow(flow, undefined, () => gate.promise, noOpening));
    await flush();
    expect(vm.state.screen.kind).toBe("blank");
    expect(vm.state.busy).toBe(true);
    vm.detach();
    const seen = states.length;
    gate.resolve(undefined);
    await flush();
    expect(states.length).toBe(seen);
    expect(errors).toEqual([]);
  });
});
