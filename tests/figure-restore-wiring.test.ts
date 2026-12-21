/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { describe, expect, it } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { createPixiView, storyBackdrop } from "../src/game/pixi-view";
import { silentFair, StoryViewModel, CONTINUE_GUARD_MS } from "../src/game/story-view";
import { SCENE_FILES } from "../src/render/scene-files";
import { castTag, ln, roundCoverApi, micro, type Look, type VarLine } from "./helpers/figure-api";
import { figureRig } from "./helpers/figure-rig";
import {
  FakeFlow,
  flush,
  step,
  trigger,
  viewRig,
  withChoices,
  continueShape,
} from "./helpers/story-view-rig";

// #108 AC 4, 5 and 6 through the pieces main.ts joins (as tests/figure-wiring.test.ts does): the
// flow gives the held cast of the save (StoryFlow.held), the story view shows it before any line,
// and a restored game cuts instead of fading. A trigger save hides the figures for the round and
// brings the same cast back at the first line after it.

const L = (text: string, tags: string[], look: Look): VarLine => ln(text, tags, look);
const held = (look: Look, scene = "cabin", cast = ["mira", "lili", "dani"]) => ({
  cast,
  look,
  scene,
});

async function wiring(opts: { restored: boolean; rounds?: boolean; held?: unknown }) {
  const fig = await figureRig();
  const { roundCover } = await roundCoverApi();
  const fades: number[] = [];
  const scene: any = new SceneDisplay<any>({
    files: SCENE_FILES,
    load: (file) => Promise.resolve({ file }),
    show: (_art, fadeMs) => void fades.push(fadeMs),
    release() {},
    onShown() {},
    reducedMotion: () => false,
  });
  const view: any = createPixiView<any>({
    app: { stage: { visible: true }, render() {} },
    display: scene,
    figures: fig.d as any,
    createIntroStage: () => {
      throw new Error("no intro in this rig");
    },
  });
  const pixi = Promise.resolve(view);
  const time = { t: 10_000 };
  let covered = false;
  let host = false;
  let ctx: any;
  const evaluate = (kind: string): void => {
    const next = roundCover(covered, host, kind);
    if (next !== covered) {
      covered = next;
      view.coverFigures(next);
    }
  };
  const flow: any = new FakeFlow();
  flow.scene = (opts.held as { scene?: string } | undefined)?.scene;
  if (opts.held) flow.held = opts.held;
  const vm = new StoryViewModel({
    onChange: (state: any) => {
      storyBackdrop(pixi as any, state, "en");
      evaluate(state.screen.kind);
    },
    onTrigger:
      opts.rounds === false
        ? silentFair
        : (c: any) => {
            ctx = c;
            host = true;
            evaluate("trigger");
          },
    now: () => time.t,
    logError: () => undefined,
  } as any);
  return {
    fig,
    vm,
    flow,
    view,
    fades,
    attach: async (first: any) => {
      // main.ts: the view is told before the story view attaches, when a cast is restored
      if (opts.restored) view.restored();
      vm.attach(flow, first);
      await flush();
      await micro();
    },
    go: async () => {
      time.t += CONTINUE_GUARD_MS + 1;
      vm.continue();
      await flush();
      await micro();
    },
    pick: async (index: number) => {
      time.t += CONTINUE_GUARD_MS + 1;
      vm.pick(index);
      await flush();
      await micro();
    },
    finishRound: async () => {
      host = false;
      await ctx.submit("good");
      await flush();
      await micro();
    },
    covered: () => covered,
  };
}

const partial = (w: Awaited<ReturnType<typeof wiring>>) =>
  w.fig.frames.flatMap((f) => f.figures).filter((f) => f.alpha > 0 && f.alpha < 1);

describe("AC 4: a restored choice shows the cast of the stop with no fade", () => {
  it("the figures are on screen at alpha 1 at their first frame, in the saved look", async () => {
    const w = await wiring({ restored: true, held: held("mended") });
    await w.attach(withChoices(["A line."], ["One", "Two"]));
    expect(w.vm.state.screen.kind).toBe("choice");
    expect(w.vm.state.figures).toMatchObject({ cast: ["mira", "lili", "dani"], look: "mended" });
    await micro();
    expect(w.fig.visible()).toHaveLength(3);
    expect(partial(w)).toEqual([]);
    expect(w.fig.last().every((f) => f.alpha === 1 && f.spec.look === "mended")).toBe(true);
    expect(w.fig.clock.starts).toBe(0);
    expect(w.fades.length).toBeGreaterThan(0);
    expect(w.fades[0]).toBe(0);
    expect(w.fig.violations).toEqual([]);
  });

  it("without the restore the same picture fades in (the control)", async () => {
    const w = await wiring({ restored: false, held: held("mended") });
    await w.attach(withChoices(["A line."], ["One", "Two"]));
    w.fig.clock.run(w.fig.FADE * 2);
    expect(partial(w).length).toBeGreaterThan(0);
  });

  it("a stop with no cast (P0-1) shows no figure and draws nothing", async () => {
    const w = await wiring({ restored: false });
    await w.attach(withChoices([], ["Stay", "Explore"]));
    expect(w.vm.state).not.toHaveProperty("figures");
    expect(w.fig.frames.flatMap((f) => f.figures)).toEqual([]);
  });

  it("the next scene after a restore fades as usual", async () => {
    const w = await wiring({ restored: true, held: held("worn") });
    w.flow.script.push(
      step([L("B.", ["scene: wood_path", castTag("mira", "lili", "dani")], "worn")]),
    );
    await w.attach(withChoices(["A."], ["One"]));
    await w.pick(0);
    w.fig.clock.run(w.fig.FADE * 2);
    expect(w.fades.slice(1).some((f) => f > 0)).toBe(true);
  });
});

describe("AC 5: a restored trigger hides the cast for the round and brings it back after", () => {
  it("never draws a figure during the round, then the same cast in the same look", async () => {
    const w = await wiring({ restored: true, held: held("mended") });
    await w.attach(trigger(["Fire."], "fire"));
    expect(w.vm.state.screen.kind).toBe("trigger");
    expect(w.vm.state.figures).toMatchObject({ look: "mended" });
    expect(w.covered()).toBe(true);
    w.fig.clock.run(w.fig.FADE * 2);
    expect(w.fig.frames.flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual([]);
    w.flow.script.push(step([L("The band line.", [], "worn")]));
    await w.finishRound();
    expect(w.vm.state.screen).toMatchObject({ text: "The band line." });
    expect(w.vm.state.figures).toMatchObject({ cast: ["mira", "lili", "dani"], look: "mended" });
    w.fig.clock.run(w.fig.FADE * 2);
    expect(w.fig.visible()).toHaveLength(3);
    expect(w.fig.last().every((f) => f.spec.look === "mended" && f.alpha === 1)).toBe(true);
    expect(w.fig.violations).toEqual([]);
  });
});

describe("AC 6: a restored post-pick game keeps the stored cast until a tagged line", () => {
  it("shows the cast at once, before the first reaction line arrives", async () => {
    const r = viewRig();
    (r.flow as any).held = held("worn");
    r.flow.scene = "cabin";
    r.vm.attach(r.flow as any, continueShape());
    await Promise.resolve();
    expect(r.vm.state.figures).toMatchObject({ cast: ["mira", "lili", "dani"], look: "worn" });
  });

  it("an untagged reaction line keeps it, a tagged one takes its own cast", async () => {
    const r = viewRig();
    (r.flow as any).held = held("worn");
    r.flow.scene = "cabin";
    r.flow.script.push(
      step([
        L("One.", [], "mended"),
        L("Two.", ["scene: wood_path", castTag("family_walk")], "gaunt"),
        L("Three.", [], "mended"),
      ]),
    );
    r.vm.attach(r.flow as any, continueShape());
    await new Promise((res) => setTimeout(res, 0));
    const seen = [r.vm.state.figures];
    await r.go();
    seen.push(r.vm.state.figures);
    await r.go();
    seen.push(r.vm.state.figures);
    expect(seen[0]).toMatchObject({ cast: ["mira", "lili", "dani"], look: "worn" });
    expect(seen[1]).toMatchObject({ cast: ["family_walk"], look: "gaunt" });
    expect(seen[2]).toMatchObject({ cast: ["family_walk"], look: "gaunt" });
  });

  it("a tag that keeps a family entry in the same scene keeps the saved look", async () => {
    const r = viewRig();
    (r.flow as any).held = held("worn", "cabin");
    r.flow.scene = "cabin";
    r.flow.script.push(
      step([L("One.", [], "mended"), L("Two.", [castTag("mira", "lili_tag", "dani")], "mended")]),
    );
    r.vm.attach(r.flow as any, continueShape());
    await new Promise((res) => setTimeout(res, 0));
    await r.go();
    expect(r.vm.state.figures).toMatchObject({ cast: ["mira", "lili_tag", "dani"], look: "worn" });
  });

  it("a saved cast of nobody shows nobody", async () => {
    const r = viewRig();
    (r.flow as any).held = { cast: [], look: "worn", scene: undefined };
    r.flow.script.push(step([L("One.", [], "mended")]));
    r.vm.attach(r.flow as any, continueShape());
    await new Promise((res) => setTimeout(res, 0));
    expect(r.vm.state).not.toHaveProperty("figures");
  });
});

describe("AC 4 and 5: the held cast of the flow, at every restore shape", () => {
  it("a choice step, a trigger step and a lines step all start from the held cast", async () => {
    for (const first of [
      withChoices(["A."], ["One"]),
      trigger(["Fire."], "fire"),
      step([L("A.", [], "worn")]),
    ]) {
      const r = viewRig();
      (r.flow as any).held = held("gaunt");
      r.flow.scene = "cabin";
      r.vm.attach(r.flow as any, first);
      await Promise.resolve();
      expect(r.vm.state.figures, JSON.stringify(first.choices)).toMatchObject({
        cast: ["mira", "lili", "dani"],
        look: "gaunt",
      });
    }
  });
});
