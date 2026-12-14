import { describe, expect, it, vi, type Mock } from "vitest";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import type { StoryFlow } from "../src/game/story-view";
import { MemoryStorage } from "../src/platform/storage";
import type { StoryStep } from "../src/story/runner";
import { LANGS, mod, type Lang } from "./helpers/intro-api";
import { storyJson } from "./helpers/story-day1";
import { FakeFlow, line, step } from "./helpers/story-view-rig";

// Issue #19, owner decision of 2026-12-11 (addendum 2, sections 2 and 4): introFlow knows when P0-1
// is answered and calls leave() on the hook; a game restored at P0-1 calls restore(). Real
// SaveFlow for the reload cases.

type PlayIntro = (lines: readonly string[]) => Promise<void>;
interface Hook {
  restore(): void;
  leave(): void;
}
const flowApi = (): Promise<{
  introFlow(f: StoryFlow, r: StoryStep | undefined, p: PlayIntro, o: Hook): StoryFlow;
}> => mod("src/game/intro-flow.ts", ["introFlow"]);
const tagApi = (): Promise<{
  isOpeningChoice(s: StoryStep, scene: string | undefined): boolean;
}> => mod("src/game/cutscene-tag.ts", ["isOpeningChoice"]);

const hook = (): { restore: Mock<() => void>; leave: Mock<() => void> } => ({
  restore: vi.fn<() => void>(),
  leave: vi.fn<() => void>(),
});
const choices = [
  { index: 0, text: "A" },
  { index: 1, text: "B" },
];
const intro = (): StoryStep =>
  step(
    [
      line("L1", "scene: wood_road", "cutscene: intro_crash"),
      line("L2"),
      line("L3"),
      line("L4"),
      line("L5"),
      line("L6", "scene: cart_camp"),
    ],
    { choices },
  );
const answer = (): StoryStep => step(["Answer."]);

describe("isOpeningChoice: a step with choices, no minigame, at the scene cart_camp", () => {
  it("is true for P0-1 and false for everything else", async () => {
    const { isOpeningChoice } = await tagApi();
    const choice = step([], { choices });
    expect(isOpeningChoice(choice, "cart_camp")).toBe(true);
    expect(isOpeningChoice(step(["x"], { choices }), "cart_camp")).toBe(true);
    expect(isOpeningChoice(choice, "cabin")).toBe(false);
    expect(isOpeningChoice(choice, "wood_road")).toBe(false);
    expect(isOpeningChoice(choice, undefined)).toBe(false);
    expect(isOpeningChoice(step([]), "cart_camp")).toBe(false);
    expect(isOpeningChoice(step(["x"]), "cart_camp")).toBe(false);
    expect(isOpeningChoice(step([], { minigame: "fire", checkpoint: "{}" }), "cart_camp")).toBe(
      false,
    );
    expect(
      isOpeningChoice(step([], { choices, minigame: "fire", checkpoint: "{}" }), "cart_camp"),
    ).toBe(false);
    expect(isOpeningChoice(step(["bye"], { ended: true }), "cart_camp")).toBe(false);
  });
});

describe("a fresh game: leave() once, on the answer to P0-1", () => {
  for (const pick of [0, 1]) {
    it(`choice ${pick}: restore never, leave once after the second next(), before it returns`, async () => {
      const { introFlow } = await flowApi();
      const fake = new FakeFlow();
      const a = answer();
      fake.script.push(intro(), a);
      const h = hook();
      const wrapped = introFlow(fake, undefined, () => Promise.resolve(), h);
      await wrapped.next();
      expect(h.leave).not.toHaveBeenCalled();
      await wrapped.choose(pick);
      expect(h.leave).not.toHaveBeenCalled();
      let seenAtReturn = -1;
      const out = await wrapped.next().then((s) => {
        seenAtReturn = h.leave.mock.calls.length;
        return s;
      });
      expect(seenAtReturn).toBe(1);
      expect(out).toEqual(a);
      expect(h.restore).not.toHaveBeenCalled();
      fake.script.push(step(["Later."]));
      await wrapped.next();
      expect(h.leave).toHaveBeenCalledTimes(1);
    });
  }

  it("the next line does not wait for the fade: a leave() that never settles holds nothing", async () => {
    const { introFlow } = await flowApi();
    const fake = new FakeFlow();
    const a = answer();
    fake.script.push(intro(), a);
    const h = { restore: vi.fn(), leave: vi.fn(() => new Promise(() => undefined)) };
    const wrapped = introFlow(fake, undefined, () => Promise.resolve(), h as unknown as Hook);
    await wrapped.next();
    expect(await wrapped.next()).toEqual(a);
    expect(h.leave).toHaveBeenCalledTimes(1);
  });

  it("a failed pick or a failed next keeps the picture: leave only when a step comes back", async () => {
    const { introFlow } = await flowApi();
    const fake = new FakeFlow();
    fake.script.push(intro(), new Error("next failed"), answer());
    const h = hook();
    const wrapped = introFlow(fake, undefined, () => Promise.resolve(), h);
    await wrapped.next();
    fake.chooseThrows = new Error("save failed");
    expect(() => wrapped.choose(0)).toThrow();
    expect(h.leave).not.toHaveBeenCalled();
    fake.chooseThrows = null;
    await wrapped.choose(0);
    await expect(wrapped.next()).rejects.toThrow("next failed");
    expect(h.leave).not.toHaveBeenCalled();
    await wrapped.next();
    expect(h.leave).toHaveBeenCalledTimes(1);
  });

  it("a hook that throws goes to the console, never into the story", async () => {
    const { introFlow } = await flowApi();
    const fake = new FakeFlow();
    const a = answer();
    fake.script.push(intro(), a);
    const log = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")].map((x) =>
      x.mockImplementation(() => undefined),
    );
    const boom = (): void => {
      throw new Error("hook failed");
    };
    const wrapped = introFlow(fake, undefined, () => Promise.resolve(), {
      restore: boom,
      leave: boom,
    });
    await wrapped.next();
    expect(await wrapped.next()).toEqual(a);
    expect(log.reduce((n, spy) => n + spy.mock.calls.length, 0)).toBeGreaterThan(0);
    vi.restoreAllMocks();
  });

  it("a play that rejects: the full step comes back as text and the story goes on", async () => {
    const { introFlow } = await flowApi();
    const fake = new FakeFlow();
    const first = intro();
    fake.script.push(first, answer());
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const wrapped = introFlow(fake, undefined, () => Promise.reject(new Error("no")), hook());
    expect(await wrapped.next()).toEqual(first);
    expect(await wrapped.next()).toEqual(answer());
    vi.restoreAllMocks();
  });
});

describe("a game restored at P0-1", () => {
  it("restore() is called once, synchronously, and the first next() after the pick leaves", async () => {
    const { introFlow } = await flowApi();
    const fake = new FakeFlow();
    fake.scene = "cart_camp";
    const a = answer();
    fake.script.push(a, step(["Later."]));
    const h = hook();
    const play = vi.fn<PlayIntro>(() => Promise.resolve());
    const wrapped = introFlow(fake, step([], { choices }), play, h);
    expect(h.restore).toHaveBeenCalledTimes(1);
    expect(h.leave).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    await wrapped.choose(1);
    expect(await wrapped.next()).toEqual(a);
    expect(h.leave).toHaveBeenCalledTimes(1);
    await wrapped.next();
    expect(h.leave).toHaveBeenCalledTimes(1);
    expect(h.restore).toHaveBeenCalledTimes(1);
  });

  it("a failed pick or next at P0-1 keeps the picture", async () => {
    const { introFlow } = await flowApi();
    const fake = new FakeFlow();
    fake.scene = "cart_camp";
    fake.script.push(new Error("next failed"), answer());
    const h = hook();
    const wrapped = introFlow(fake, step([], { choices }), () => Promise.resolve(), h);
    await expect(wrapped.next()).rejects.toThrow();
    expect(h.leave).not.toHaveBeenCalled();
    await wrapped.next();
    expect(h.leave).toHaveBeenCalledTimes(1);
  });

  it("a restore() that throws goes to the console and the flow still works", async () => {
    const { introFlow } = await flowApi();
    const fake = new FakeFlow();
    fake.scene = "cart_camp";
    fake.script.push(answer());
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const wrapped = introFlow(fake, step([], { choices }), () => Promise.resolve(), {
      restore: () => {
        throw new Error("no");
      },
      leave: vi.fn(),
    });
    expect(await wrapped.next()).toEqual(answer());
    vi.restoreAllMocks();
  });

  const others: [string, StoryStep, string | undefined][] = [
    ["a choice at another scene", step([], { choices }), "cabin"],
    ["a choice in an old save without a scene", step([], { choices }), undefined],
    ["a minigame at cart_camp", step([], { minigame: "fire", checkpoint: "{}" }), "cart_camp"],
    ["the continue step after a pick (no choices)", step([]), "cart_camp"],
    ["an ended game", step(["bye"], { ended: true }), "cart_camp"],
  ];
  for (const [name, resumed, scene] of others) {
    it(`${name}: neither restore nor leave, the flow is used as it is`, async () => {
      const { introFlow } = await flowApi();
      const fake = new FakeFlow();
      fake.scene = scene;
      fake.script.push(step(["X"]), step(["Y"]));
      const h = hook();
      const play = vi.fn<PlayIntro>(() => Promise.resolve());
      const wrapped = introFlow(fake, resumed, play, h);
      expect(wrapped).toBe(fake);
      await wrapped.next();
      await wrapped.next();
      expect(h.restore).not.toHaveBeenCalled();
      expect(h.leave).not.toHaveBeenCalled();
      expect(play).not.toHaveBeenCalled();
    });
  }
});

// The real save flow: the autosave of the first step is written before the intro is shown, so a
// reload during the intro, at the cart lines or at P0-1 lands on P0-1 (restore, no play).
const KEY = "opening";
const IDS = { en: "en-build", hu: "hu-build" };
const deps = (storage: MemoryStorage, lang: Lang): SaveFlowDeps => ({
  store: new SaveStore({ storage, key: KEY, buildIds: IDS }),
  loadStory: () => Promise.resolve(storyJson(lang)),
});
async function reload(
  raw: string,
  lang: Lang,
): Promise<{ restore: number; leave: number; play: number; same: boolean }> {
  const { introFlow } = await flowApi();
  const storage = new MemoryStorage();
  await storage.set(KEY, raw);
  const boot = await SaveFlow.boot(deps(storage, lang));
  if (boot.kind !== "resume") throw new Error("no resume");
  const h = hook();
  const play = vi.fn<PlayIntro>(() => Promise.resolve());
  const wrapped = introFlow(boot.flow, boot.step, play, h);
  return {
    restore: h.restore.mock.calls.length,
    leave: h.leave.mock.calls.length,
    play: play.mock.calls.length,
    same: wrapped === (boot.flow as unknown),
  };
}

describe("AC 6 with the real SaveFlow: reload and restore", () => {
  for (const lang of LANGS) {
    it(`${lang}: a reload during the intro, the cart lines or at P0-1 restores the picture once and plays no intro`, async () => {
      const storage = new MemoryStorage();
      const flow = await SaveFlow.newGame(deps(storage, lang), lang, "normal");
      await flow.next();
      const raw = (await storage.get(KEY)) as string;
      expect(raw).not.toBeNull();
      const got = await reload(raw, lang);
      expect(got).toMatchObject({ restore: 1, leave: 0, play: 0 });
    });

    it(`${lang}: a reload after the pick, at a later choice and at a minigame: neither restore nor leave`, async () => {
      const storage = new MemoryStorage();
      const flow = await SaveFlow.newGame(deps(storage, lang), lang, "normal");
      let s = await flow.next();
      const saves: { kind: string; raw: string }[] = [];
      for (let i = 0; i < 12 && !s.ended; i++) {
        if (s.minigame !== undefined) {
          saves.push({ kind: "minigame", raw: (await storage.get(KEY)) as string });
          s = await flow.accept("fair");
        } else if (s.choices.length > 0) {
          if (i > 0) saves.push({ kind: "choice", raw: (await storage.get(KEY)) as string });
          await flow.choose(0);
          saves.push({ kind: "after pick", raw: (await storage.get(KEY)) as string });
          s = await flow.next();
        } else break;
      }
      const kinds = new Set(saves.map((x) => x.kind));
      expect([...kinds].sort()).toEqual(["after pick", "choice", "minigame"]);
      for (const save of saves) {
        const got = await reload(save.raw, lang);
        expect(got.restore, save.kind).toBe(0);
        expect(got.leave, save.kind).toBe(0);
        expect(got.play, save.kind).toBe(0);
        expect(got.same, save.kind).toBe(true);
      }
    });
  }
});
