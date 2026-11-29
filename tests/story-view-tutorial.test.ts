import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveFlow } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { CONTINUE_GUARD_MS, StoryViewModel } from "../src/game/story-view";
import { MemoryStorage } from "../src/platform/storage";
import type { StoryStep } from "../src/story/runner";
import { storyJson } from "./helpers/story-day1";
import {
  FakeFlow,
  flush,
  line,
  step,
  trigger,
  viewRig,
  withChoices,
  type ViewRig,
} from "./helpers/story-view-rig";

// Issue #17 AC 1, 2, 5, 6 and 8 on the view-model: the card is part of StoryViewState (key only),
// keyed to the showing of a line. Fails until story-view.ts has the card and closeCard().

afterEach(() => vi.restoreAllMocks());

const SLOT = "tutorial.hint.slot_costs";
const tagged = (text: string, id: string): StoryStep["lines"][number] =>
  line(text, "scene: cabin", `tutorial: ${id}`);
const choiceStep = (text: string, id: string): StoryStep =>
  step([tagged(text, id)], {
    choices: [
      { index: 0, text: "A" },
      { index: 1, text: "B" },
    ],
  });

async function opened(extra: StoryStep[] = [step(["After."])]): Promise<ViewRig> {
  const r = viewRig();
  r.flow.script.push(step([tagged("Where to begin?", "slot_costs"), "Second."]), ...extra);
  r.vm.attach(r.flow);
  await flush();
  return r;
}

describe("#17 AC 1: a tagged line opens the card in the same emit as the line", () => {
  it("line screen: card key, focus card, new seq, all in one state", async () => {
    const r = await opened();
    const s = r.vm.state;
    expect(s.screen).toEqual({ kind: "line", text: "Where to begin?" });
    expect(s.card).toEqual({ key: SLOT });
    expect(s.focus).toBe("card");
    const before = r.states.at(-2);
    expect(s.seq).toBeGreaterThan(before?.seq ?? -1);
    // no earlier emission shows the line without the card
    for (const st of r.states)
      if (st.screen.kind === "line") expect(st.card, "line emitted without its card").toBeDefined();
  });

  it("choice screen with text (slot_costs and leave_cost shape) opens the card", async () => {
    const r = viewRig();
    r.flow.script.push(choiceStep("Where to begin?", "leave_cost"));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.card).toEqual({ key: "tutorial.hint.leave_cost" });
    expect(r.vm.state.focus).toBe("card");
  });

  it("the state holds the key and never the hint text or the tag text", async () => {
    const r = await opened();
    const json = JSON.stringify(r.states);
    expect(json).not.toMatch(/tutorial:|A day has time|Egy napba/u);
  });

  it("an untagged line has no card", async () => {
    const r = viewRig();
    r.flow.script.push(step(["Plain."]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.card).toBeUndefined();
    expect(r.vm.state.focus).toBe("continue");
  });

  it("a second tagged line opens its own card after the first closed", async () => {
    const r = viewRig();
    r.flow.script.push(step([tagged("A", "slot_costs"), tagged("B", "band_result")]));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.closeCard();
    r.pastGuard();
    r.vm.continue();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "B" });
    expect(r.vm.state.card).toEqual({ key: "tutorial.hint.band_result" });
  });

  it("after a close, re-emits, busy toggles and a failed call never reopen the card", async () => {
    const r = viewRig();
    r.flow.script.push(choiceStep("Where to begin?", "slot_costs"));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.closeCard();
    const closedAt = r.states.length - 1;
    expect(r.vm.state.card).toBeUndefined();
    // a failed pick (#47 AC 14): the screen comes back, enabled, with no card
    r.flow.chooseThrows = new Error("boom");
    await r.pick(1);
    expect(r.errors).toHaveLength(1);
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.busy).toBe(false);
    expect(r.vm.state.card).toBeUndefined();
    expect(r.states.length).toBeGreaterThan(closedAt + 1);
    for (const st of r.states.slice(closedAt)) expect(st.card).toBeUndefined();
  });

  it("a failed next() on a closed line restores it with no card", async () => {
    const r = viewRig();
    r.flow.script.push(step([tagged("Only.", "night_cost")]), new Error("net"));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.closeCard();
    await r.go();
    expect(r.errors).toHaveLength(1);
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Only." });
    expect(r.vm.state.card).toBeUndefined();
  });
});

describe("#17 AC 2: the card blocks the story until it is closed, with the guard", () => {
  it("continue() and pick() do nothing while the card is open", async () => {
    const r = await opened();
    const n = r.states.length;
    r.pastGuard();
    r.vm.continue();
    r.vm.pick(0);
    await flush();
    expect(r.flow.count("next")).toBe(1);
    expect(r.flow.count("choose")).toBe(0);
    expect(r.states).toHaveLength(n);
    expect(r.vm.state.card).toBeDefined();
  });

  it("pick() does nothing while the card is open on a choice screen", async () => {
    const r = viewRig();
    r.flow.script.push(choiceStep("Where to begin?", "slot_costs"));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.pick(0);
    await flush();
    expect(r.flow.count("choose")).toBe(0);
    expect(r.vm.state.busy).toBe(false);
  });

  it("(a) closeCard() inside the guard does nothing; after it, it closes", async () => {
    const r = await opened();
    r.clock.t += CONTINUE_GUARD_MS - 1;
    const n = r.states.length;
    r.vm.closeCard();
    expect(r.vm.state.card).toBeDefined();
    expect(r.states).toHaveLength(n);
    r.clock.t += 2;
    r.vm.closeCard();
    expect(r.vm.state.card).toBeUndefined();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Where to begin?" });
  });

  it("(c) closeCard(true), a key repeat, does nothing, also after the guard", async () => {
    const r = await opened();
    r.pastGuard();
    r.vm.closeCard(true);
    expect(r.vm.state.card).toBeDefined();
    r.vm.closeCard(false);
    expect(r.vm.state.card).toBeUndefined();
  });

  it("closeCard() with no card does nothing", async () => {
    const r = viewRig();
    r.flow.script.push(step(["Plain."]));
    r.vm.attach(r.flow);
    await flush();
    const n = r.states.length;
    r.pastGuard();
    r.vm.closeCard();
    expect(r.states).toHaveLength(n);
  });

  it("(b) after the close the guard restarts for continue()", async () => {
    const r = await opened();
    r.pastGuard();
    r.vm.closeCard();
    expect(r.vm.state.focus).toBe("continue");
    r.vm.continue();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Where to begin?" });
    r.pastGuard();
    r.vm.continue();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Second." });
  });

  it("(b) after the close the guard restarts for pick(), focus goes to the first option", async () => {
    const r = viewRig();
    r.flow.script.push(choiceStep("Where to begin?", "slot_costs"), step(["Done."]));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.closeCard();
    expect(r.vm.state.focus).toBe("first-option");
    r.vm.pick(0);
    await flush();
    expect(r.flow.count("choose")).toBe(0);
    await r.pick(0);
    expect(r.flow.count("choose")).toBe(1);
  });

  it("closing bumps seq so the view moves focus", async () => {
    const r = await opened();
    const seq = r.vm.state.seq;
    r.pastGuard();
    r.vm.closeCard();
    expect(r.vm.state.seq).toBeGreaterThan(seq);
  });

  it("the card is not opened while a pick is pending (busy), and closeCard is a no-op then", async () => {
    const r = viewRig();
    r.flow.script.push(choiceStep("Where to begin?", "slot_costs"));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.closeCard();
    await r.pick(0); // next() waits: no scripted answer
    expect(r.vm.state.busy).toBe(true);
    expect(r.vm.state.card).toBeUndefined();
    const n = r.states.length;
    r.pastGuard();
    r.vm.closeCard();
    expect(r.states).toHaveLength(n);
    await r.flow.answer("next", step([tagged("Next day.", "band_result")]));
    expect(r.vm.state.card).toEqual({ key: "tutorial.hint.band_result" });
  });

  it("the card never opens on the next untagged line", async () => {
    const r = await opened();
    r.pastGuard();
    r.vm.closeCard();
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Second." });
    expect(r.vm.state.card).toBeUndefined();
    expect(r.vm.state.focus).toBe("continue");
  });
});

describe("#17 AC 5: reload", () => {
  it("attach with a replayed tagged line opens the card again, silently", () => {
    const flow = new FakeFlow();
    const r = viewRig({ flow });
    r.vm.attach(flow, step([tagged("Evening comes.", "night_cost")]));
    expect(r.vm.state.card).toEqual({ key: "tutorial.hint.night_cost" });
    expect(r.vm.state.focus).toBe("card");
    expect(flow.calls).toEqual([]);
    expect(r.errors).toEqual([]);
  });

  it("attach with a choice-only step (a choice save) shows the options and no card", () => {
    const flow = new FakeFlow();
    const r = viewRig({ flow });
    r.vm.attach(flow, withChoices([], ["A", "B"]));
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.card).toBeUndefined();
  });

  it("a trigger resume (lines cleared) shows no card", async () => {
    const flow = new FakeFlow();
    flow.script.push(step(["Done."]));
    const r = viewRig({ flow });
    r.vm.attach(flow, { ...trigger([], "fire"), lines: [tagged("Band line.", "band_result")] });
    await flush();
    for (const s of r.states) expect(s.card).toBeUndefined();
  });

  for (const [tag, lang] of [
    ["slot_costs", "en"],
    ["slot_costs", "hu"],
    ["leave_cost", "en"],
    ["leave_cost", "hu"],
  ] as const) {
    it(`known limit, real story (${lang}): a reload at the ${tag} choice shows the options and no card`, async () => {
      const storage = new MemoryStorage();
      const store = new SaveStore({
        storage,
        key: "tut-limit",
        buildIds: { en: "en-build", hu: "hu-build" },
      });
      const deps = { store, loadStory: () => Promise.resolve(storyJson(lang)) };
      const flow = await SaveFlow.newGame(deps, lang, "normal");
      let s = await flow.next();
      for (let n = 0; n < 500 && !s.lines.some((l) => l.tags.includes(`tutorial: ${tag}`)); n++) {
        expect(s.ended).toBe(false);
        if (s.minigame !== undefined) s = await flow.accept("fair");
        else if (s.choices.length > 0) {
          await flow.choose(s.choices[0]?.index ?? 0);
          s = await flow.next();
        } else s = await flow.next();
      }
      expect(s.lines.some((l) => l.tags.includes(`tutorial: ${tag}`))).toBe(true);
      expect(s.choices.length).toBeGreaterThan(0);
      const boot = await SaveFlow.boot(deps);
      expect(boot.kind).toBe("resume");
      if (boot.kind !== "resume") return;
      const vm = new StoryViewModel({ onChange: () => undefined, now: () => 0 });
      vm.attach(boot.flow, boot.step);
      await flush();
      expect(vm.state.screen.kind).toBe("choice");
      expect(vm.state.card).toBeUndefined();
    }, 60_000);
  }
});

describe("#17 AC 6: unknown or empty tutorial id", () => {
  for (const tag of ["tutorial: nope", "tutorial:"]) {
    it(`"${tag}" plays normally: no card, no logError, a console warning`, async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const r = viewRig();
      r.flow.script.push(step([line("Real.", tag), "Next."]));
      r.vm.attach(r.flow);
      await flush();
      expect(r.vm.state.screen).toEqual({ kind: "line", text: "Real." });
      expect(r.vm.state.card).toBeUndefined();
      expect(r.vm.state.focus).toBe("continue");
      await r.go();
      expect(r.vm.state.screen).toEqual({ kind: "line", text: "Next." });
      expect(r.errors).toEqual([]);
      expect(warn).toHaveBeenCalled();
      for (const s of r.states) expect(s.card).toBeUndefined();
    });
  }
});

describe("#17 AC 8: teardown", () => {
  it("detach() while the card is open emits a state without a card", async () => {
    const r = await opened();
    expect(r.vm.state.card).toBeDefined();
    r.vm.detach();
    expect(r.vm.state.card).toBeUndefined();
    expect(r.states.at(-1)?.card).toBeUndefined();
  });

  it("a new attach() while the card is open drops it", async () => {
    const r = await opened();
    r.vm.attach(r.flow, withChoices([], ["A"]));
    expect(r.vm.state.card).toBeUndefined();
    expect(r.vm.state.screen.kind).toBe("choice");
  });

  it("a late next() answer after detach renders no card", async () => {
    const r = viewRig();
    r.vm.attach(r.flow); // next() waits
    r.vm.detach();
    const n = r.states.length;
    await r.flow.answer("next", step([tagged("Late.", "slot_costs")]));
    expect(r.states).toHaveLength(n);
    expect(r.vm.state.card).toBeUndefined();
  });
});
