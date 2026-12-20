/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { describe, expect, it, vi } from "vitest";
import { storyBackdrop } from "../src/game/pixi-view";
import type { StoryViewState } from "../src/game/story-view";
import { castTag, ln, type Look, type VarLine } from "./helpers/figure-api";
import { flush, step, trigger, viewRig, withChoices, type ViewRig } from "./helpers/story-view-rig";

// #107 AC 2, 7 and 10 in the story view (src/game/story-view.ts): state.figures is the held cast
// and its look at the line on show, present only when the cast is not empty, and it follows the
// scene wherever the scene follows (setScreen, closeCard, attach, reset, the end value of choice,
// trigger and end screens). Lines carry their own vars (the runner reads them with the line).

const cast = (...ids: string[]): string[] => [castTag(...ids)];
const L = (text: string, tags: string[], look: Look): VarLine => ln(text, tags, look);
const figuresOf = (s: StoryViewState): unknown => (s as { figures?: unknown }).figures;
const at = (r: ViewRig): unknown => figuresOf(r.vm.state);

describe("AC 2: the cast of the line on show, in the look of that line", () => {
  it("a tagged line shows its cast and the look of its own values", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([L("A.", ["scene: cabin", ...cast("mira", "lili", "dani")], "mended")]),
    );
    r.vm.attach(r.flow);
    await flush();
    expect(at(r)).toMatchObject({ cast: ["mira", "lili", "dani"], look: "mended" });
  });

  it("is absent, not empty, when the cast is empty", async () => {
    const r = viewRig();
    r.flow.script.push(step([L("A.", ["scene: cabin"], "mended")]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state).not.toHaveProperty("figures");
  });

  it("the next lines keep the cast and the look, whatever their own values are", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([
        L("A.", ["scene: cabin", ...cast("mira", "lili", "dani")], "worn"),
        L("B.", [], "mended"),
        L("C.", [], "gaunt"),
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    const seen = [at(r)];
    await r.go();
    seen.push(at(r));
    await r.go();
    seen.push(at(r));
    for (const f of seen) expect(f).toMatchObject({ cast: ["mira", "lili", "dani"], look: "worn" });
  });

  it("the look is the one at the line, not at the end of the step", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([
        L("A.", ["scene: cabin", ...cast("mira", "lili", "dani")], "gaunt"),
        L("B.", [], "mended"),
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    expect(at(r)).toMatchObject({ look: "gaunt" });
  });

  it("a text-less tag line gives its cast to the line after it", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([L("", ["scene: cabin", ...cast("lili")], "mended"), L("B.", [], "worn")]),
    );
    r.vm.attach(r.flow);
    await flush();
    expect(at(r)).toMatchObject({ cast: ["lili"], look: "mended" });
  });

  it("a scene tag without a cast tag removes the figures", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([
        L("A.", ["scene: cabin", ...cast("mira")], "worn"),
        L("B.", ["scene: wood_path"], "worn"),
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    expect(at(r)).toBeDefined();
    await r.go();
    expect(r.vm.state.scene).toBe("wood_path");
    expect(r.vm.state).not.toHaveProperty("figures");
  });

  it("a new scene with a cast tag reads the look again", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([
        L("A.", ["scene: cabin", ...cast("mira", "lili", "dani")], "worn"),
        L("B.", ["scene: wood_path", ...cast("mira", "lili", "dani")], "mended"),
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(at(r)).toMatchObject({ look: "mended" });
  });

  it("the cast is carried from step to step", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([L("A.", ["scene: cabin", ...cast("mira", "lili", "dani")], "worn")]),
      step([L("B.", [], "mended")]),
    );
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.vm.state.screen).toMatchObject({ text: "B." });
    expect(at(r)).toMatchObject({ cast: ["mira", "lili", "dani"], look: "worn" });
  });

  it("the tutorial card and its closing keep the figures", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([L("A.", ["scene: cabin", ...cast("mira"), "tutorial: slot_costs"], "worn")]),
    );
    r.vm.attach(r.flow);
    await flush();
    const before = at(r);
    expect(before).toBeDefined();
    expect(r.vm.state.card).toBeDefined();
    r.pastGuard();
    r.vm.closeCard();
    expect(r.vm.state.card).toBeUndefined();
    expect(at(r)).toEqual(before);
  });

  it("a choice screen shows the figures of the last line, with the vars of that line", async () => {
    const r = viewRig();
    const s = withChoices(["x"], ["Go", "Stay"]);
    r.flow.script.push({
      ...s,
      lines: [
        L("A.", ["scene: cabin", ...cast("mira", "lili", "dani")], "worn"),
        L("What now?", [], "mended"),
      ],
    });
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(at(r)).toMatchObject({ cast: ["mira", "lili", "dani"], look: "worn" });
  });

  it("the end screen shows the figures of the last line", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([L("A.", ["scene: cabin", ...cast("mira")], "gaunt")], { ended: true }),
    );
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("end");
    expect(at(r)).toMatchObject({ cast: ["mira"], look: "gaunt" });
  });
});

describe("AC 10: Patch only changes the cast, never the look of the family", () => {
  it(
    "the naming line keeps the look of the " + "line before, whatever its own values give",
    async () => {
      const r = viewRig();
      r.flow.script.push(
        step([
          L("Before.", ["scene: cabin", ...cast("mira", "lili", "dani")], "worn"),
          L("Dani: a dog.", cast("mira", "lili", "dani", "dog"), "mended"),
        ]),
      );
      r.vm.attach(r.flow);
      await flush();
      await r.go();
      expect(at(r)).toMatchObject({ cast: ["mira", "lili", "dani", "dog"], look: "worn" });
    },
  );

  it("the sleeping Patch in the night keeps the look of the huddle", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([
        L("Supper.", ["scene: cabin", ...cast("family_huddle")], "gaunt"),
        L("Night.", cast("family_huddle", "dog_sleep"), "mended"),
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(at(r)).toMatchObject({ cast: ["family_huddle", "dog_sleep"], look: "gaunt" });
  });
});

describe("AC 7: the round and the lines after it", () => {
  it(
    "the trigger screen holds the cast, and " + "the first line after the round the same look",
    async () => {
      const r = viewRig({ onTrigger: () => undefined });
      r.flow.script.push({
        ...trigger(["x"]),
        lines: [L("Fire.", ["scene: cabin", ...cast("mira", "lili", "dani")], "worn")],
      });
      r.vm.attach(r.flow);
      await flush();
      await r.go();
      expect(r.vm.state.screen.kind).toBe("trigger");
      expect(at(r)).toMatchObject({ cast: ["mira", "lili", "dani"], look: "worn" });
      r.flow.script.push(step([L("The band line.", [], "mended")]));
      r.handled[0]?.accept("good");
      await flush();
      expect(r.vm.state.screen).toMatchObject({ text: "The band line." });
      expect(at(r)).toMatchObject({ cast: ["mira", "lili", "dani"], look: "worn" });
    },
  );
});

describe("AC 6: a new game and a reload start with no figures", () => {
  it("detach clears the figures and a new attach starts with an empty carry", async () => {
    const r = viewRig();
    r.flow.script.push(step([L("A.", ["scene: cabin", ...cast("mira")], "worn")]));
    r.vm.attach(r.flow);
    await flush();
    expect(at(r)).toBeDefined();
    r.vm.detach();
    expect(r.vm.state).not.toHaveProperty("figures");
    r.flow.script.push(step(["No tag here."]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.screen).toMatchObject({ text: "No tag here." });
    expect(r.vm.state).not.toHaveProperty("figures");
  });

  it(
    "a resumed choice step (a reload) shows " + "no figures until the story tags them again",
    async () => {
      const r = viewRig();
      r.flow.scene = "cabin";
      r.vm.attach(r.flow, withChoices([], ["Go", "Stay"]));
      await flush();
      expect(r.vm.state.screen.kind).toBe("choice");
      expect(r.vm.state).not.toHaveProperty("figures");
    },
  );
});

describe("AC 2: storyBackdrop hands the figures to the view", () => {
  const view = () => {
    const want = vi.fn();
    return { want, pixi: Promise.resolve({ want }) };
  };

  it("passes scene, language and figures", async () => {
    const { want, pixi } = view();
    const figures = { cast: ["mira", "lili", "dani"], look: "worn" };
    storyBackdrop(
      pixi as never,
      { screen: { kind: "line", text: "A." }, scene: "cabin", figures } as never,
      "en",
    );
    await flush();
    expect(want).toHaveBeenCalledTimes(1);
    expect(want).toHaveBeenCalledWith("cabin", "en", figures);
  });

  it("without figures the third argument is undefined", async () => {
    const { want, pixi } = view();
    storyBackdrop(
      pixi as never,
      { screen: { kind: "line", text: "A." }, scene: "cabin" } as never,
      "hu",
    );
    await flush();
    expect(want.mock.calls[0]?.slice(0, 2)).toEqual(["cabin", "hu"]);
    expect(want.mock.calls[0]?.[2]).toBeUndefined();
  });

  it("a blank state without a scene still asks for nothing", async () => {
    const { want, pixi } = view();
    storyBackdrop(
      pixi as never,
      {
        screen: { kind: "blank" },
        scene: undefined,
        figures: { cast: ["mira"], look: "worn" },
      } as never,
      "en",
    );
    await flush();
    expect(want).not.toHaveBeenCalled();
  });
});
