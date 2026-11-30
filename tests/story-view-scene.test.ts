import { describe, expect, it } from "vitest";
import { SaveFlow, type SaveFlowDeps } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { SceneDisplay } from "../src/game/scene-display";
import { CONTINUE_GUARD_MS, StoryViewModel, type StoryFlow } from "../src/game/story-view";
import { compileInk } from "./helpers/ink-compile";
import { StubStorage } from "./helpers/storage-stubs";
import {
  deferred,
  FakeFlow,
  flush,
  line,
  step,
  viewRig,
  withChoices,
} from "./helpers/story-view-rig";

// #18 AC 1, 5, 6, 7, 8, 15, 17, 18, 19: the display scene of the screen on show.
// state.scene is per shown line (new), the header scene stays the step-end value (existing).

const hold = (): { onTrigger: () => void } => ({ onTrigger: () => undefined });
const trig = (texts: (string | ReturnType<typeof line>)[]): ReturnType<typeof step> =>
  step(texts, { minigame: "fire", checkpoint: "{}" });

describe("AC 1, 17: the scene follows the line on show", () => {
  it("two tags in a step: wood_path on the walk lines, manor_gate from the dusk line", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([
        line("Walk.", "scene: wood_path"),
        line("Lili."),
        line("Dani."),
        line("Dusk.", "scene: manor_gate"),
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    const seen = [r.vm.state.scene];
    for (let i = 0; i < 3; i++) {
      await r.go();
      seen.push(r.vm.state.scene);
    }
    expect(seen).toEqual(["wood_path", "wood_path", "wood_path", "manor_gate"]);
  });

  it("flow.scene (the step end) is not what a line shows", async () => {
    const r = viewRig();
    r.flow.scene = "manor_gate";
    r.flow.script.push(step([line("A", "scene: wood_path"), line("B", "scene: manor_gate")]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.scene).toBe("wood_path");
    await r.go();
    expect(r.vm.state.scene).toBe("manor_gate");
  });

  it("a step without a tag keeps the scene of the step before", async () => {
    const r = viewRig();
    r.flow.script.push(step([line("A", "scene: cabin")]), step(["B", "C"]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.vm.state.scene).toBe("cabin");
    await r.go();
    expect(r.vm.state.scene).toBe("cabin");
  });

  it("the blank and busy state between steps keeps the previous scene", async () => {
    const r = viewRig();
    r.flow.script.push(step([line("A", "scene: cabin")]));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.continue();
    expect(r.vm.state.busy).toBe(true);
    expect(r.vm.state.scene).toBe("cabin");
    await r.flow.answer("next", step(["B"]));
    expect(r.vm.state.scene).toBe("cabin");
  });
});

describe("AC 18: a tag on an empty-text line", () => {
  it("applies from the next shown line", async () => {
    const r = viewRig();
    r.flow.script.push(step([line("A", "scene: a")]), step([line("", "scene: b"), "B", "C"]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.scene).toBe("a");
    await r.go();
    expect(r.vm.state.scene).toBe("b");
    await r.go();
    expect(r.vm.state.scene).toBe("b");
  });

  it("a tag on a trailing empty line applies to the choice screen", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([line("A", "scene: a"), line("", "scene: b")], {
        choices: [{ index: 0, text: "x" }],
      }),
    );
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.scene).toBe("b");
  });
});

describe("AC 1 and 19: choice and trigger screens show the step-end scene", () => {
  it("the last line of a choice step and its options show the last tag of the step", async () => {
    const r = viewRig();
    r.flow.script.push({
      ...withChoices(["x"], ["Go"]),
      lines: [line("A", "scene: one"), line("B", "scene: two"), line("C")],
    });
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.scene).toBe("one");
    await r.go();
    expect(r.vm.state.scene).toBe("two");
    await r.go();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.scene).toBe("two");
  });

  it("the trigger screen shows the step-end scene", async () => {
    const r = viewRig(hold());
    r.flow.script.push(trig([line("A", "scene: one"), line("B", "scene: two")]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.scene).toBe("one");
    await r.go();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(r.vm.state.scene).toBe("two");
  });

  it("the end screen shows the step-end scene", async () => {
    const r = viewRig();
    r.flow.script.push(step([line("A", "scene: one"), line("B", "scene: two")], { ended: true }));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("end");
    expect(r.vm.state.scene).toBe("two");
  });
});

describe("AC 15: the scene stays until a new tag line", () => {
  it("after a minigame accept the next step without a tag keeps the scene", async () => {
    const r = viewRig(hold());
    r.flow.script.push(trig([line("A", "scene: cart_camp")]), step(["After."]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(r.vm.state.scene).toBe("cart_camp");
    r.handled[0]?.accept("good");
    await flush();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "After." });
    expect(r.vm.state.scene).toBe("cart_camp");
  });

  it("submit (the minigame host) keeps it too, and a new tag changes it", async () => {
    let submit: ((b: "good") => Promise<boolean>) | undefined;
    const r = viewRig({ onTrigger: (ctx) => (submit = ctx.submit) });
    r.flow.script.push(trig([line("A", "scene: cart_camp")]), step([line("B", "scene: cabin")]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(await submit?.("good")).toBe(true);
    expect(r.vm.state.scene).toBe("cabin");
  });

  it("a failed accept keeps the trigger screen and its scene", async () => {
    let submit: ((b: "good") => Promise<boolean>) | undefined;
    const r = viewRig({ onTrigger: (ctx) => (submit = ctx.submit) });
    r.flow.script.push(trig([line("A", "scene: cart_camp")]), new Error("boom"));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(await submit?.("good")).toBe(false);
    expect(r.vm.state.scene).toBe("cart_camp");
  });
});

describe("AC 5: a picture that loads slowly never blocks Continue", () => {
  it("Continue works while the scene load is pending", async () => {
    const pending = deferred<{ file: string }>();
    const display = new SceneDisplay<{ file: string }>({
      files: new Set(["cabin.svg", "default.svg"]),
      load: () => pending.promise,
      show: () => undefined,
      release: () => undefined,
      onShown: () => undefined,
      reducedMotion: () => false,
    });
    const flow = new FakeFlow();
    const states: string[] = [];
    let clock = 10_000;
    const vm = new StoryViewModel({
      onChange: (s) => {
        display.want(s.scene, "en");
        states.push(s.screen.kind === "line" ? s.screen.text : s.screen.kind);
      },
      now: () => clock,
    });
    flow.script.push(step([line("A", "scene: cabin"), "B"]));
    vm.attach(flow);
    await flush();
    clock += CONTINUE_GUARD_MS + 1;
    vm.continue();
    await flush();
    expect(vm.state.screen).toEqual({ kind: "line", text: "B" });
  });
});

describe("AC 8: new game", () => {
  it("attach without a step starts with no scene, also after an earlier game", async () => {
    const r = viewRig();
    r.flow.script.push(step([line("A", "scene: cabin")]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.scene).toBe("cabin");
    const next = new FakeFlow();
    next.script.push(step(["Fresh."]));
    r.vm.attach(next as StoryFlow);
    expect(r.vm.state.scene).toBeUndefined();
    await flush();
    expect(r.vm.state.scene).toBeUndefined();
  });

  it("the first scene of the new game shows from its first tagged line", async () => {
    const r = viewRig();
    r.flow.script.push(step([line("Fresh.", "scene: wood_road")]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.scene).toBe("wood_road");
  });
});

// Real SaveFlow over a compiled story: the header and the display scene agree at each stop.
const INK = `
VAR mg_fire = ""
-> a
=== a ===
First. # scene: one
Second. # scene: two
Third.
+ [Pick] -> b
=== b ===
Hello. # scene: three
Strike. # minigame: fire
Later. # scene: four
-> END
`;
const KEY = "dontgiveup.save.1:/dont-give-up/";
const IDS = { en: "en-build-1", hu: "hu-build-1" };

function deps(storage: StubStorage): SaveFlowDeps {
  const story = compileInk(INK);
  return {
    store: new SaveStore({
      storage,
      key: KEY,
      buildIds: IDS,
      now: () => new Date("2026-11-27T15:00:00Z"),
    }),
    loadStory: () => Promise.resolve(story),
  };
}
const header = async (d: SaveFlowDeps): Promise<string | undefined> =>
  (await d.store.read())?.header.scene;

describe("AC 19, 6, 7: the header at a stop and the resume", () => {
  it("at a choice and at a trigger the display scene equals flow.scene and the header scene", async () => {
    const storage = new StubStorage();
    const d = deps(storage);
    const flow = await SaveFlow.newGame(d, "en", "normal");
    const r = viewRig({ ...hold(), flow: flow as unknown as FakeFlow });
    r.vm.attach(flow);
    await flush();
    await r.go();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.scene).toBe("two");
    expect(flow.scene).toBe("two");
    expect(await header(d)).toBe("two");
    await r.pick(0);
    await flush();
    await r.go();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(r.vm.state.scene).toBe("three");
    expect(flow.scene).toBe("three");
    expect(await header(d)).toBe("three");
  });

  it("a resume at a trigger shows the saved scene before any new tag", async () => {
    const storage = new StubStorage();
    const d = deps(storage);
    const flow = await SaveFlow.newGame(d, "en", "normal");
    await flow.next();
    await flow.choose(0);
    await flow.next();
    const boot = await SaveFlow.boot(deps(storage));
    if (boot.kind !== "resume") throw new Error("expected a resume");
    const r = viewRig({ ...hold(), flow: boot.flow as unknown as FakeFlow });
    r.vm.attach(boot.flow, boot.step);
    await flush();
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(r.vm.state.scene).toBe("three");
  });

  it("a resume at a choice shows the saved scene before any new tag", async () => {
    const storage = new StubStorage();
    const d = deps(storage);
    const flow = await SaveFlow.newGame(d, "en", "normal");
    await flow.next();
    const boot = await SaveFlow.boot(deps(storage));
    if (boot.kind !== "resume") throw new Error("expected a resume");
    const r = viewRig({ flow: boot.flow as unknown as FakeFlow });
    r.vm.attach(boot.flow, boot.step);
    await flush();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.scene).toBe("two");
  });

  it("a fake flow with a saved scene seeds a resume at a trigger and at a choice", async () => {
    for (const s of [trig([]), withChoices(["x"], ["go"])]) {
      const r = viewRig(hold());
      r.flow.scene = "cart_camp";
      r.vm.attach(r.flow, s);
      await flush();
      expect(r.vm.state.scene, s.minigame ?? "choice").toBe("cart_camp");
    }
  });

  it("an unknown saved scene id is kept as it is (the display falls back, not the state)", async () => {
    const r = viewRig();
    r.flow.scene = "no_such_place";
    r.vm.attach(r.flow, step(["Odd."]));
    await flush();
    expect(r.vm.state.scene).toBe("no_such_place");
  });
});
