/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { introFlow } from "../src/game/intro-flow";
import { createPixiView, storyBackdrop } from "../src/game/pixi-view";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import type { StoryStep } from "../src/story/runner";
import { compileInk } from "./helpers/ink-compile";
import { StubStorage } from "./helpers/storage-stubs";
import { FakeFlow, flush, step, trigger, viewRig, withChoices } from "./helpers/story-view-rig";

// #76 AC 9, 10, 15, 24, 25: `hope` is read through the runner once per step, the band goes with the
// view state to the picture, and nothing about it is saved.

class BandFlow extends FakeFlow {
  value = "low";
  reads = 0;
  get band(): string {
    this.reads++;
    return this.value;
  }
}

const bandOf = (s: unknown): unknown => (s as { band?: unknown }).band;

describe("AC 10: the view reads the band once per step", () => {
  it("every line of the step shows it, read after the step and not again", async () => {
    const flow = new BandFlow();
    flow.value = "steady";
    flow.script.push(withChoices(["One.", "Two.", "Three."], ["a"]));
    const r = viewRig({ flow });
    r.vm.attach(flow);
    await flush();
    expect(bandOf(r.vm.state)).toBe("steady");
    const reads = flow.reads;
    flow.value = "bright";
    await r.go();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(bandOf(r.vm.state)).toBe("steady");
    expect(flow.reads).toBe(reads);
  });

  it("the next step brings the new band", async () => {
    const flow = new BandFlow();
    flow.script.push(withChoices(["One."], ["a"]), withChoices(["Two."], ["b"]));
    const r = viewRig({ flow });
    r.vm.attach(flow);
    await flush();
    expect(bandOf(r.vm.state)).toBe("low");
    flow.value = "steady";
    await r.pick(0);
    expect(bandOf(r.vm.state)).toBe("steady");
  });

  it("closing a tutorial card keeps the band", async () => {
    const flow = new BandFlow();
    flow.script.push(step([{ text: "One.", tags: ["tutorial: slot_costs"] }, "Two."]));
    const r = viewRig({ flow });
    r.vm.attach(flow);
    await flush();
    expect(r.vm.state.card).toBeTruthy();
    flow.value = "bright";
    r.pastGuard();
    r.vm.closeCard();
    expect(r.vm.state.card).toBeUndefined();
    expect(bandOf(r.vm.state)).toBe("low");
  });

  it("AC 24: a resume with a given step shows the restored band at once", () => {
    const flow = new BandFlow();
    flow.value = "bright";
    flow.scene = "cabin";
    const r = viewRig({ flow });
    r.vm.attach(flow, withChoices([], ["a"]));
    expect(bandOf(r.states.find((s) => s.screen.kind === "choice"))).toBe("bright");
  });
});

describe("AC 15: a round", () => {
  it("keeps the band behind it and takes the new one at the first step after it", async () => {
    const flow = new BandFlow();
    flow.script.push(trigger(["Strike."]));
    let submit: ((b: "good") => Promise<boolean>) | undefined;
    const r = viewRig({ flow, onTrigger: (ctx) => (submit = ctx.submit) });
    r.vm.attach(flow);
    await flush();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(bandOf(r.vm.state)).toBe("low");
    flow.value = "steady";
    flow.script.push(withChoices(["Warm."], ["a"]));
    await submit?.("good");
    await flush();
    expect(bandOf(r.vm.state)).toBe("steady");
  });
});

describe("AC 25: the intro flow keeps the band of the flow", () => {
  it("a new game and a game restored at the first choice", () => {
    const inner = new BandFlow();
    const play = (): Promise<void> => Promise.resolve();
    const hook = { restore() {}, leave() {} };
    expect(bandOf(introFlow(inner, undefined, play, hook))).toBe("low");
    inner.scene = "cart_camp";
    expect(bandOf(introFlow(inner, withChoices([], ["a", "b"]), play, hook))).toBe("low");
  });
});

const MAIN = `
VAR hope = 2
VAR mg_fire = ""
-> a
=== a ===
One. # scene: cart_camp
+ [Explore]
  ~ hope = hope + 2
  -> b
+ [Stay]
  ~ hope = hope - 1
  -> b
+ [Climb]
  ~ hope = 3
  Cold start.
  ~ hope = 6
  -> b
=== b ===
Walk. # scene: wood_path
Strike. # minigame: fire
{mg_fire != "fair":
    ~ hope = hope + 2
}
Done.
+ [Again] -> b
`;

const NOW = new Date("2026-12-22T10:00:00.000Z");
function world(source = MAIN, storage = new StubStorage()) {
  const store = new SaveStore({
    storage,
    key: "k",
    buildIds: { en: "b", hu: "b" },
    now: () => NOW,
  });
  const json = compileInk(source);
  const deps: SaveFlowDeps = { store, loadStory: () => Promise.resolve(json) };
  return { storage, deps };
}
async function resume(deps: SaveFlowDeps): Promise<{ flow: SaveFlow; step: StoryStep }> {
  const boot = await SaveFlow.boot(deps);
  if (boot.kind !== "resume") throw new Error("expected a resume");
  return boot;
}
const fresh = (deps: SaveFlowDeps): Promise<SaveFlow> =>
  SaveFlow.newGame(deps, "en", "normal" as never);

describe("AC 9, 10, 24 and 25: SaveFlow.band is hopeBand of the ink variable", () => {
  it("a new game at hope 2 is low", async () => {
    const flow = await fresh(world().deps);
    await flow.next();
    expect(bandOf(flow)).toBe("low");
  });

  it("follows the choice and the round", async () => {
    const flow = await fresh(world().deps);
    await flow.next();
    await flow.choose(0);
    await flow.next();
    expect(bandOf(flow)).toBe("steady");
    await flow.accept("good");
    expect(bandOf(flow)).toBe("bright");
  });

  it("is the value after the step, not one from inside it", async () => {
    const flow = await fresh(world().deps);
    await flow.next();
    await flow.choose(2);
    await flow.next();
    expect(bandOf(flow)).toBe("bright");
  });

  it.each([
    ["there is no hope variable", "VAR other = 1"],
    ["hope is not a number", 'VAR hope = "x"'],
    ["hope is above 10", "VAR hope = 99"],
  ])("is steady with no error when %s", async (_what, start) => {
    const flow = await fresh(world(start + "\nHello.\n+ [A] -> END\n").deps);
    await flow.next();
    expect(bandOf(flow)).toBe("steady");
  });

  it("resume at a choice, after a pick and at a trigger gives the restored band", async () => {
    const w = world();
    const flow = await fresh(w.deps);
    await flow.next();
    expect(bandOf((await resume(w.deps)).flow)).toBe("low");
    await flow.choose(0);
    const picked = await resume(w.deps);
    await picked.flow.next();
    expect(bandOf(picked.flow)).toBe("steady");
    await flow.next();
    const atTrigger = await resume(w.deps);
    expect(atTrigger.step.minigame).toBe("fire");
    expect(bandOf(atTrigger.flow)).toBe("steady");
    await atTrigger.flow.accept("good");
    expect(bandOf((await resume(w.deps)).flow)).toBe("bright");
  });

  it("saves no band and no list of visible groups", async () => {
    const w = world(MAIN.replace("VAR hope = 2", "VAR hope = 7"));
    const flow = await fresh(w.deps);
    await flow.next();
    expect(bandOf(flow)).toBe("bright");
    const raw = (await w.storage.inner.get("k")) as string;
    const header = (JSON.parse(raw) as { header: object }).header;
    expect(JSON.stringify(header)).not.toMatch(/band|bright|steady|detail|light/u);
  });
});

/** A fake display that records what it was asked for. */
function fakeDisplay() {
  const display = {
    want: vi.fn(() => Promise.resolve()),
    preload: vi.fn(() => Promise.resolve()),
    reset: vi.fn(),
    showsOwn: vi.fn(() => Promise.resolve(true)),
    keepPrevious: vi.fn(),
  };
  const view = createPixiView<unknown>({
    app: { stage: { visible: true }, render() {} },
    display: display as never,
    createIntroStage: () => ({}) as never,
  }) as any;
  return { display, view };
}

describe("AC 10, 24 and 25: the band goes with every picture that is asked for", () => {
  it("want passes it on", () => {
    const { display, view } = fakeDisplay();
    view.want("cabin", "en", undefined, "bright");
    expect(display.want).toHaveBeenCalledWith("cabin", "en", { band: "bright" });
  });

  it("a restored game: a cut, with the band", () => {
    const { display, view } = fakeDisplay();
    view.restored();
    view.want("cabin", "hu", undefined, "low");
    expect(display.want).toHaveBeenCalledWith("cabin", "hu", { fadeMs: 0, band: "low" });
  });

  it("the story backdrop passes the band of the state, the same in both languages", async () => {
    for (const lang of ["en", "hu"] as const) {
      const want = vi.fn();
      storyBackdrop(
        Promise.resolve({ want }) as never,
        { screen: { kind: "end" }, scene: "cabin", band: "steady" } as never,
        lang,
      );
      await flush();
      expect(want).toHaveBeenCalledWith("cabin", lang, undefined, "steady");
    }
  });

  it("the intro: backdrops and the load ahead take the band of the intro", () => {
    const { display, view } = fakeDisplay();
    const pictures = view.intro("en", "low");
    pictures.backdrop("wood_road", { fadeMs: 0, flatIfLate: true });
    pictures.preload("cart_camp");
    expect(display.want).toHaveBeenCalledWith("wood_road", "en", {
      fadeMs: 0,
      flatIfLate: true,
      band: "low",
    });
    expect(display.preload).toHaveBeenCalledWith("cart_camp", "en", "low");
  });

  it("main.ts passes the band to both intro() calls, the intro's and the still's", () => {
    const src = readFileSync("src/main.ts", "utf8");
    const calls = [...src.matchAll(/\.intro\(\s*lang\s*(?:,\s*([\w.]+(?:\(\))?)\s*)?\)/gu)];
    expect(calls.map((c) => c[1])).toEqual(["band()", "flow.band"]);
    expect(src).toMatch(/playIntro\(\s*still,\s*lines,\s*\(\)\s*=>\s*flow\.band\s*\)/u);
  });

  it("AC 9: main.ts forwards every argument of show to the layer, the form included", () => {
    const src = readFileSync("src/main.ts", "utf8");
    expect(src).toMatch(/show:\s*\(\s*\.\.\.(\w+)\s*\)\s*=>\s*layer\.show\(\s*\.\.\.\1\s*\)/u);
  });

  it("main.ts passes the variant to the layer's load and the band to its show", () => {
    const src = readFileSync("src/main.ts", "utf8");
    expect(src).toMatch(/layer\.load\((\.\.\.|[^()]*,)/u);
    expect(src).toMatch(/layer\.show\((\.\.\.|[^()]*,[^()]*,)/u);
  });
});
