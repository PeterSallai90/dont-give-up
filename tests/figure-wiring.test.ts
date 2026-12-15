/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { describe, expect, it } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { createPixiView, storyBackdrop } from "../src/game/pixi-view";
import { silentFair, StoryViewModel, CONTINUE_GUARD_MS } from "../src/game/story-view";
import { SCENE_FILES } from "../src/render/scene-files";
import { castTag, ln, roundCoverApi, micro, type Look, type VarLine } from "./helpers/figure-api";
import { figureRig, type RigOptions } from "./helpers/figure-rig";
import { FakeFlow, flush, step } from "./helpers/story-view-rig";

// #107 AC 6 and 7 through the pieces main.ts joins: the real story view, storyBackdrop, the real
// SceneDisplay (its showsOwn gives the figures their backdrop), roundCover and FigureDisplay. The
// PixiView is the real createPixiView of src/game/pixi-view.ts (what main.ts uses); a round host is
// a flag the test flips.

const trio = (look: Look, ...scene: string[]): string[] => [
  ...scene,
  castTag("mira", "lili", "dani"),
];
const L = (text: string, tags: string[], look: Look): VarLine => ln(text, tags, look);

async function wiring(opts: RigOptions = {}, rounds = true) {
  const fig = await figureRig(opts);
  const { roundCover } = await roundCoverApi();
  const scene: any = new SceneDisplay<any>({
    files: SCENE_FILES,
    load: (file) => Promise.resolve({ file }),
    show() {},
    release() {},
    onShown() {},
    reducedMotion: () => true,
  });
  const view = createPixiView<any>({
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
  const flow = new FakeFlow();
  const vm = new StoryViewModel({
    onChange: (state: any) => {
      storyBackdrop(pixi as any, state, "en");
      evaluate(state.screen.kind);
    },
    onTrigger: rounds
      ? (c: any) => {
          ctx = c;
          host = true;
          evaluate("trigger");
        }
      : silentFair,
    now: () => time.t,
    logError: () => undefined,
  } as any);
  return {
    fig,
    vm,
    flow,
    view,
    attach: async () => {
      vm.attach(flow);
      await flush();
      await micro();
    },
    go: async () => {
      time.t += CONTINUE_GUARD_MS + 1;
      vm.continue();
      await flush();
      await micro();
    },
    /** The host of a round hides (Retry) or shows again, the screen stays a trigger screen. */
    hostVisible: (on: boolean) => {
      host = on;
      evaluate(vm.state.screen.kind);
    },
    finishRound: async (band: "good") => {
      host = false;
      await ctx.submit(band);
      await flush();
      await micro();
    },
    covered: () => covered,
    shownFigures: () => (vm.state as any).figures,
  };
}

const FIRE = { minigame: "fire", checkpoint: "{}" };

describe("AC 7: the round hides the figures, the story after it brings them back", () => {
  it(
    "the cast before the round is drawn again " + "in the same look at the first line after it",
    async () => {
      const w = await wiring();
      w.flow.script.push(step([L("Fire.", trio("worn", "scene: cabin"), "worn")], FIRE));
      await w.attach();
      w.fig.clock.run(w.fig.FADE * 2);
      const before = w.fig.visible();
      expect(before).toHaveLength(3);
      await w.go();
      expect(w.vm.state.screen.kind).toBe("trigger");
      expect(w.covered()).toBe(true);
      expect(w.fig.visible()).toEqual([]);
      expect(w.fig.released).toEqual([]);
      w.flow.script.push(step([L("The band line.", [], "mended")]));
      await w.finishRound("good");
      expect(w.vm.state.screen).toMatchObject({ text: "The band line." });
      expect(w.shownFigures()).toMatchObject({ look: "worn" });
      w.fig.clock.run(w.fig.FADE * 2);
      expect(w.fig.visible()).toEqual(before);
      expect(w.fig.last().every((f) => f.alpha === 1 && f.spec.look === "worn")).toBe(true);
      expect(w.fig.loads).toHaveLength(3);
      expect(w.fig.violations).toEqual([]);
    },
  );

  it(
    "a Retry does not flash the figures: the host " +
      "hides and shows with the screen still a trigger",
    async () => {
      const w = await wiring();
      w.flow.script.push(step([L("Fire.", trio("worn", "scene: cabin"), "worn")], FIRE));
      await w.attach();
      w.fig.clock.run(w.fig.FADE * 2);
      await w.go();
      const mark = w.fig.frames.length;
      w.hostVisible(false);
      await micro();
      w.fig.clock.run(w.fig.FADE);
      w.hostVisible(true);
      await micro();
      w.fig.clock.run(w.fig.FADE);
      expect(w.fig.frames.slice(mark).flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual(
        [],
      );
      expect(w.covered()).toBe(true);
    },
  );

  it(
    "without a registered minigame the figures " +
      "simply stay, at alpha 1, through the trigger screen",
    async () => {
      const w = await wiring({}, false);
      w.flow.script.push(step([L("Fire.", trio("worn", "scene: cabin"), "worn")], FIRE));
      await w.attach();
      w.fig.clock.run(w.fig.FADE * 2);
      const before = w.fig.visible();
      const mark = w.fig.frames.length;
      w.flow.script.push(step([L("After.", [], "mended")]));
      await w.go();
      await micro();
      expect(w.covered()).toBe(false);
      expect(w.fig.visible()).toEqual(before);
      expect(w.fig.frames.slice(mark).flatMap((f) => f.figures.filter((x) => x.alpha < 1))).toEqual(
        [],
      );
      expect(w.fig.loads).toHaveLength(3);
    },
  );
});

describe("AC 6: a scene change or a new game while the files are loading", () => {
  it("a new scene while the old figures load: the old ones are released unseen", async () => {
    const w = await wiring({ hold: true });
    w.flow.script.push(
      step([
        L("A.", trio("worn", "scene: cabin"), "worn"),
        L("B.", trio("mended", "scene: wood_path"), "mended"),
      ]),
    );
    await w.attach();
    await w.go();
    expect(w.vm.state.scene).toBe("wood_path");
    await w.fig.land();
    w.fig.clock.run(w.fig.FADE * 2);
    expect(w.fig.last().length).toBe(3);
    expect(w.fig.last().every((f) => f.spec.look === "mended")).toBe(true);
    const shownOld = w.fig.frames.flatMap((f) => f.figures).filter((f) => f.spec.look === "worn");
    expect(shownOld).toEqual([]);
    expect(w.fig.violations).toEqual([]);
  });

  it("a new game while the files load: nothing of the old game shows or leaks", async () => {
    const w = await wiring({ hold: true });
    w.flow.script.push(step([L("A.", trio("worn", "scene: cabin"), "worn")]));
    await w.attach();
    expect(w.fig.pendingLoads()).toBeGreaterThan(0);
    w.vm.detach();
    w.view.reset(false);
    await w.fig.land();
    w.fig.clock.run(w.fig.FADE * 2);
    expect(w.fig.frames.flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual([]);
    expect([...w.fig.released].sort((a, b) => a.n - b.n)).toEqual(w.fig.created);
    expect(w.shownFigures()).toBeUndefined();
  });

  it("a hidden stage takes the figures away at once, and the next game starts clean", async () => {
    const w = await wiring();
    w.flow.script.push(step([L("A.", trio("worn", "scene: cabin"), "worn")]));
    await w.attach();
    w.fig.clock.run(w.fig.FADE * 2);
    expect(w.fig.visible()).toHaveLength(3);
    w.vm.detach();
    w.view.show(false);
    expect(w.fig.visible()).toEqual([]);
    expect(w.fig.released).toHaveLength(3);
    w.view.show(true);
    w.fig.clock.run(w.fig.FADE * 2);
    expect(w.fig.visible()).toEqual([]);
    expect(w.fig.violations).toEqual([]);
  });

  it(
    "the figures wait for their own backdrop: " + "over the fallback picture none is loaded",
    async () => {
      const w = await wiring();
      w.flow.script.push(step([L("A.", trio("worn", "scene: no_such_scene"), "worn")]));
      await w.attach();
      w.fig.clock.run(w.fig.FADE * 2);
      expect(w.fig.loads).toEqual([]);
      expect(w.fig.visible()).toEqual([]);
      expect(w.vm.state.screen).toMatchObject({ text: "A." });
    },
  );
});
