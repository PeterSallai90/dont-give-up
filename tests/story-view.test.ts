import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveFlow, STORAGE_WAIT_MS } from "../src/game/save-flow";
import { SaveStore } from "../src/game/save-store";
import { SettingsMenu } from "../src/game/settings-menu";
import {
  CONTINUE_GUARD_MS,
  silentFair,
  StoryViewModel,
  type StoryViewState,
} from "../src/game/story-view";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";
import { compileInk } from "./helpers/ink-compile";
import { bootedRunning } from "./helpers/shell-rig";
import { StubStorage } from "./helpers/storage-stubs";
import {
  continueShape,
  ended,
  FakeFlow,
  flush,
  hasScreenText,
  line,
  step,
  trigger,
  viewRig,
  withChoices,
} from "./helpers/story-view-rig";

// Issue #47 (47a): the view-model of the story and choice view. Written before the code: they fail
// until src/game/story-view.ts lands (technical plan, section A and the AC table).

afterEach(() => {
  vi.useRealTimers();
});

const kinds = (states: StoryViewState[]): string[] => states.map((s) => s.screen.kind);

describe("AC 1: new game", () => {
  it("attach without a step calls next() once; nothing shows before the first line", async () => {
    const r = viewRig();
    r.flow.script.push(step(["The road is long.", "Snow falls."]));
    r.vm.attach(r.flow);
    expect(r.flow.calls).toEqual(["next"]);
    expect(r.vm.state.screen.kind).toBe("blank");
    await flush();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "The road is long." });
    expect(kinds(r.states).filter((k) => k !== "blank")[0]).toBe("line");
    expect(r.flow.calls).toEqual(["next"]);
  });

  it("is blank and not busy before attach", () => {
    const r = viewRig();
    expect(r.vm.state.screen.kind).toBe("blank");
    expect(r.vm.state.busy).toBe(false);
  });
});

describe("AC 2: lines", () => {
  it("shows the lines of a step one by one, in order, one per continue", async () => {
    const r = viewRig();
    r.flow.script.push(step(["One.", "Two.", "Three."]), withChoices([], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    expect(hasScreenText(r.vm.state)).toBe("One.");
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Two." });
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Three." });
    expect(r.flow.calls).toEqual(["next"]);
  });

  it("passes text verbatim: markup stays a plain string", async () => {
    const r = viewRig();
    r.flow.script.push(step(["<b>x</b> & <img src=x onerror=1>", "end"]));
    r.vm.attach(r.flow);
    await flush();
    expect(hasScreenText(r.vm.state)).toBe("<b>x</b> & <img src=x onerror=1>");
  });

  it("skips lines with empty text and shows no tag text", async () => {
    // "tutorial: hint" is an unknown id: #17 warns once on the console, silenced here.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = viewRig();
    r.flow.script.push(
      step([
        line("", "scene: cabin"),
        line("Real.", "tutorial: hint", "pov: mira"),
        line("", "x"),
        "Next.",
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Real." });
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Next." });
    for (const s of r.states) {
      expect(JSON.stringify(s)).not.toMatch(/tutorial|scene: cabin|pov/u);
    }
    warn.mockRestore();
  });

  it("a double tap shows the next line once and never skips one", async () => {
    const r = viewRig();
    r.flow.script.push(step(["A", "B", "C"]));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.continue();
    r.clock.t += 40;
    r.vm.continue();
    await flush();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "B" });
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "C" });
  });

  it("ignores continue inside the guard of a fresh screen and accepts it just after", async () => {
    const r = viewRig();
    r.flow.script.push(step(["A", "B"]));
    r.vm.attach(r.flow);
    await flush();
    r.vm.continue();
    expect(hasScreenText(r.vm.state)).toBe("A");
    r.clock.t += CONTINUE_GUARD_MS;
    r.vm.continue();
    expect(hasScreenText(r.vm.state)).toBe("B");
  });

  it("ignores continue while a call is pending", async () => {
    const r = viewRig();
    r.vm.attach(r.flow);
    expect(r.vm.state.busy).toBe(true);
    r.pastGuard();
    r.vm.continue();
    await r.flow.answer("next", step(["A", "B"]));
    expect(hasScreenText(r.vm.state)).toBe("A");
    expect(r.vm.state.busy).toBe(false);
  });

  it("nothing advances on a timer", async () => {
    vi.useFakeTimers();
    const r = viewRig();
    r.flow.script.push(step(["A", "B"]));
    r.vm.attach(r.flow);
    await flush();
    const before = r.states.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(r.states.length).toBe(before);
    expect(hasScreenText(r.vm.state)).toBe("A");
  });

  it("focus hint: continue on a line, first option on options, lines after a pick and at the end", async () => {
    const r = viewRig();
    r.flow.script.push(step(["A", "B"]), withChoices([], ["x", "y"]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.focus).toBe("continue");
    const seq1 = r.vm.state.seq;
    await r.go();
    expect(r.vm.state.seq).toBeGreaterThan(seq1);
    await r.go();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(r.vm.state.focus).toBe("first-option");
    r.flow.script.push(ended(["Done."]));
    await r.pick(0);
    expect(r.vm.state.focus === "continue" || r.vm.state.focus === "lines").toBe(true);
    await r.go();
    expect(r.vm.state.screen.kind).toBe("end");
    expect(r.vm.state.focus).toBe("lines");
  });
});

describe("AC 3: choice stop", () => {
  it("shows the last line with every option in order, keeping the option indices", async () => {
    const r = viewRig();
    r.flow.script.push(withChoices(["Where to?"], ["North", "South", "Stay"], 3));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.screen).toEqual({
      kind: "choice",
      text: "Where to?",
      options: [
        { index: 3, text: "North" },
        { index: 4, text: "South" },
        { index: 5, text: "Stay" },
      ],
    });
    expect(r.vm.state.busy).toBe(false);
  });

  it("with several lines, only the last one sits with the options", async () => {
    const r = viewRig();
    r.flow.script.push(withChoices(["One.", "Two."], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "One." });
    await r.go();
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(hasScreenText(r.vm.state)).toBe("Two.");
  });

  it("a single option still waits for the tap", async () => {
    const r = viewRig();
    r.flow.script.push(withChoices(["Only way."], ["Go"]));
    r.vm.attach(r.flow);
    await flush();
    await vi.waitFor(() => expect(r.vm.state.screen.kind).toBe("choice"));
    expect(r.flow.calls).toEqual(["next"]);
  });

  it("a step with options and no lines shows options with no text", async () => {
    const r = viewRig();
    r.flow.script.push(withChoices([], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    const s = r.vm.state.screen;
    expect(s.kind).toBe("choice");
    if (s.kind === "choice") expect(s.text).toBeUndefined();
  });

  it("a tap inside the guard of fresh options does nothing", async () => {
    const r = viewRig();
    r.flow.script.push(withChoices(["Q"], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    r.vm.pick(0);
    await flush();
    expect(r.flow.count("choose")).toBe(0);
    expect(r.vm.state.busy).toBe(false);
  });
});

describe("AC 4: pick", () => {
  it("disables at once, awaits choose, then calls next and plays the reaction", async () => {
    const r = viewRig();
    r.flow.chooseHeld = true;
    r.flow.script.push(withChoices(["Q"], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.pick(1);
    expect(r.vm.state.busy).toBe(true);
    expect(r.vm.state.focus).toBe("lines");
    expect(r.flow.calls).toEqual(["next", "choose:1"]);
    await flush();
    expect(r.flow.calls).toEqual(["next", "choose:1"]);
    await r.flow.answer("choose");
    expect(r.flow.calls).toEqual(["next", "choose:1", "next"]);
    await r.flow.answer("next", step(["Reaction 1.", "Reaction 2."]));
    expect(r.vm.state.busy).toBe(false);
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Reaction 1." });
  });

  it("a second tap while the pick is pending changes nothing", async () => {
    const r = viewRig();
    r.flow.chooseHeld = true;
    r.flow.script.push(withChoices(["Q"], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    r.pastGuard();
    r.vm.pick(0);
    r.clock.t += 1000;
    r.vm.pick(1);
    r.vm.pick(0);
    await flush();
    expect(r.flow.calls.filter((c) => c.startsWith("choose"))).toEqual(["choose:0"]);
  });

  it("the picked options never come back; pick on a line screen is ignored", async () => {
    const r = viewRig();
    r.flow.script.push(withChoices(["Q"], ["a", "b"]), step(["R1", "R2"]));
    r.vm.attach(r.flow);
    await flush();
    await r.pick(0);
    expect(r.vm.state.screen.kind).toBe("line");
    r.pastGuard();
    r.vm.pick(0);
    await flush();
    expect(r.flow.count("choose")).toBe(1);
    const at = r.states.findIndex((s) => s.screen.kind === "line" && s.screen.text === "R1");
    expect(at).toBeGreaterThan(-1);
    expect(r.states.slice(at).every((s) => s.screen.kind !== "choice")).toBe(true);
  });
});

describe("AC 5: resume at a choice", () => {
  it("attach with a choice step shows the options alone and calls nothing", () => {
    const r = viewRig();
    r.vm.attach(r.flow, withChoices([], ["a", "b"]));
    expect(r.vm.state.screen).toEqual({
      kind: "choice",
      options: [
        { index: 0, text: "a" },
        { index: 1, text: "b" },
      ],
    });
    expect(r.vm.state.focus).toBe("first-option");
    expect(r.flow.calls).toEqual([]);
  });

  it("scene comes from the flow on a resume", () => {
    const r = viewRig();
    r.flow.scene = "hall";
    r.vm.attach(r.flow, withChoices([], ["a"]));
    expect(r.vm.state.scene).toBe("hall");
  });
});

describe("AC 6: resume after a pick", () => {
  it("the continue shape calls next() once and plays the reaction from its first line", async () => {
    const r = viewRig();
    r.flow.script.push(step(["Reaction 1.", "Reaction 2."]));
    r.vm.attach(r.flow, continueShape());
    expect(r.flow.calls).toEqual(["next"]);
    await flush();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Reaction 1." });
    expect(r.flow.count("choose")).toBe(0);
  });

  it("a second continue shape from next() is a failure, not a loop", async () => {
    const r = viewRig();
    r.flow.script.push(continueShape(), continueShape());
    r.vm.attach(r.flow, continueShape());
    await flush();
    expect(r.flow.calls).toEqual(["next"]);
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.vm.state.busy).toBe(false);
    expect(r.vm.state.screen.kind).toBe("blank");
  });
});

describe("AC 8a: the trigger seam", () => {
  it("lead-in lines show with continue; after the last one the handler runs once", async () => {
    const calls: string[] = [];
    const r = viewRig({ onTrigger: (ctx) => calls.push(ctx.id) });
    r.flow.script.push(trigger(["Dry wood.", "She strikes."], "fire"));
    r.vm.attach(r.flow);
    await flush();
    expect(hasScreenText(r.vm.state)).toBe("Dry wood.");
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "She strikes." });
    expect(calls).toEqual([]);
    await r.go();
    expect(calls).toEqual(["fire"]);
    expect(r.vm.state.screen.kind).toBe("trigger");
    expect(r.handled[0]?.resumed).toBe(false);
  });

  it("a trigger step with no lead-in lines calls the handler at once", async () => {
    const r = viewRig({ onTrigger: () => undefined });
    r.flow.script.push(trigger([], "patch"));
    r.vm.attach(r.flow);
    await flush();
    expect(r.handled.map((h) => h.id)).toEqual(["patch"]);
  });

  it("the default silentFair accepts 'fair' once, busy while pending, then plays the next step", async () => {
    const r = viewRig();
    r.flow.script.push(trigger(["Lead."]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.flow.calls).toEqual(["next", "accept:fair"]);
    expect(r.vm.state.busy).toBe(true);
    r.pastGuard();
    r.vm.continue();
    await r.flow.answer("accept", step(["Warm now.", "Better."]));
    expect(r.vm.state.busy).toBe(false);
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Warm now." });
    expect(r.flow.count("accept")).toBe(1);
  });

  it("silentFair is a handler that calls accept('fair') once", () => {
    const accepted: string[] = [];
    silentFair({
      id: "fire",
      step: trigger([]),
      resumed: false,
      look: "worn",
      signal: new AbortController().signal,
      accept: (b) => accepted.push(b),
    });
    expect(accepted).toEqual(["fair"]);
  });

  it("a custom handler can accept any band; a second accept call is ignored", async () => {
    const r = viewRig({ onTrigger: (ctx) => ctx.accept("good") });
    r.flow.script.push(trigger([]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.flow.calls).toEqual(["next", "accept:good"]);
    r.handled[0]?.accept("poor");
    r.handled[0]?.accept("good");
    await flush();
    expect(r.flow.count("accept")).toBe(1);
  });

  it("the handler gets the step with its checkpoint", async () => {
    let seen: unknown;
    const r = viewRig({
      onTrigger: (ctx) => {
        seen = ctx.step;
      },
    });
    const t = trigger(["x"], "fire");
    r.flow.script.push(t);
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(seen).toBe(t);
  });
});

describe("AC 8b: reload onto the trigger shape", () => {
  it("the handler runs at once with resumed true, no line, no next, one accept('fair')", async () => {
    const r = viewRig();
    r.vm.attach(r.flow, trigger([], "fire"));
    expect(r.flow.calls).toEqual(["accept:fair"]);
    expect(r.vm.state.screen.kind).not.toBe("line");
    await r.flow.answer("accept", step(["After."]));
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "After." });
    expect(r.flow.count("next")).toBe(0);
    expect(r.flow.count("accept")).toBe(1);
  });

  it("a custom handler sees resumed: true", () => {
    const r = viewRig({ onTrigger: () => undefined });
    r.vm.attach(r.flow, trigger([], "fire"));
    expect(r.handled).toHaveLength(1);
    expect(r.handled[0]?.resumed).toBe(true);
  });
});

describe("AC 10: settings never touch the story", () => {
  it("opening the panel, changing the mode and closing leave the view and the flow alone", async () => {
    const rig = await bootedRunning("normal");
    const menu = new SettingsMenu({ shell: rig.shell });
    const r = viewRig();
    r.flow.script.push(withChoices(["Q"], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    const before = JSON.stringify(r.vm.state);
    const calls = [...r.flow.calls];
    const seen = r.states.length;
    menu.open();
    menu.setMode("easy");
    await flush();
    menu.close();
    expect(JSON.stringify(r.vm.state)).toBe(before);
    expect(r.flow.calls).toEqual(calls);
    expect(r.states.length).toBe(seen);
  });
});

describe("AC 11: gear, New game, late results", () => {
  it("detach gives blank and aborts the trigger signal", async () => {
    const r = viewRig({ onTrigger: () => undefined });
    r.flow.script.push(trigger([]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.handled[0]?.aborted()).toBe(false);
    r.vm.detach();
    expect(r.vm.state.screen.kind).toBe("blank");
    expect(r.handled[0]?.aborted()).toBe(true);
  });

  it("a late next() result after detach renders nothing and calls nothing", async () => {
    const r = viewRig();
    r.vm.attach(r.flow);
    r.vm.detach();
    const seen = r.states.length;
    await r.flow.answer("next", step(["Ghost."]));
    expect(r.states.length).toBe(seen);
    expect(r.vm.state.screen.kind).toBe("blank");
    expect(r.flow.calls).toEqual(["next"]);
  });

  it("a late choose() result after detach does not call next", async () => {
    const r = viewRig();
    r.flow.chooseHeld = true;
    r.flow.script.push(withChoices(["Q"], ["a"]));
    r.vm.attach(r.flow);
    await flush();
    await r.pick(0);
    r.vm.detach();
    await r.flow.answer("choose");
    expect(r.flow.calls).toEqual(["next", "choose:0"]);
    expect(r.vm.state.screen.kind).toBe("blank");
  });

  it("a late accept() result after detach renders nothing", async () => {
    const r = viewRig();
    r.vm.attach(r.flow, trigger([]));
    r.vm.detach();
    const seen = r.states.length;
    await r.flow.answer("accept", step(["Ghost."]));
    expect(r.states.length).toBe(seen);
    expect(r.vm.state.screen.kind).toBe("blank");
  });

  it("a late result from the old flow after a new attach is dropped", async () => {
    const r = viewRig();
    r.vm.attach(r.flow);
    const second = new FakeFlow();
    second.script.push(step(["Fresh."]));
    r.vm.attach(second);
    await flush();
    await r.flow.answer("next", step(["Stale."]));
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Fresh." });
    expect(r.flow.calls).toEqual(["next"]);
    expect(second.calls).toEqual(["next"]);
  });

  it("nothing is written after a new game: the late result makes no further store write", async () => {
    const storage = new StubStorage();
    const store = new SaveStore({
      storage,
      key: "k",
      buildIds: { en: "e", hu: "h" },
    });
    const src = compileInk(
      ["Cold.", "She strikes. # minigame: fire", "-> END"]
        .join("\n")
        .replace("Cold.", 'VAR mg_fire = ""\nCold.'),
    );
    const flow = await SaveFlow.newGame(
      { store, loadStory: () => Promise.resolve(src) },
      "en",
      "normal",
    );
    storage.holdOn.add("set");
    const vm = new StoryViewModel({ onChange: () => undefined, logError: () => undefined });
    vm.attach(flow);
    await flush();
    const writes = storage.calls.filter((c) => c.startsWith("set")).length;
    vm.detach();
    storage.release();
    await flush();
    await new Promise((res) => setTimeout(res, 20));
    expect(storage.calls.filter((c) => c.startsWith("set")).length).toBe(writes);
    expect(vm.state.screen.kind).toBe("blank");
  });
});

describe("AC 12: the end", () => {
  it("shows the last line, then one more continue, then the end", async () => {
    const r = viewRig();
    r.flow.script.push(ended(["The gate opens.", "Mira steps in."]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Mira steps in." });
    expect(r.vm.state.focus).toBe("continue");
    await r.go();
    expect(r.vm.state.screen).toEqual({ kind: "end" });
    expect(r.vm.state.focus).toBe("lines");
  });

  it("an ended step with no lines goes to the end at once", async () => {
    const r = viewRig();
    r.flow.script.push(ended([]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.screen).toEqual({ kind: "end" });
  });

  it("the end ignores continue and pick, and calls nothing more", async () => {
    const r = viewRig();
    r.flow.script.push(ended([]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    await r.pick(0);
    expect(r.vm.state.screen).toEqual({ kind: "end" });
    expect(r.flow.calls).toEqual(["next"]);
  });

  it("with the real flow the save is gone at the end", async () => {
    const storage = new StubStorage();
    const store = new SaveStore({ storage, key: "k", buildIds: { en: "e", hu: "h" } });
    const src = compileInk("Last.\n-> END");
    const flow = await SaveFlow.newGame(
      { store, loadStory: () => Promise.resolve(src) },
      "en",
      "normal",
    );
    const vm = new StoryViewModel({
      onChange: () => undefined,
      logError: () => undefined,
      now: () => 0,
    });
    vm.attach(flow);
    await new Promise((res) => setTimeout(res, 20));
    expect(vm.state.screen).toEqual({ kind: "line", text: "Last." });
    expect(await storage.inner.get("k")).toBeNull();
  });
});

describe("AC 5 and 6 with the real flow", () => {
  const SRC = compileInk(
    [
      "-> start",
      "=== start ===",
      "Mira wakes.",
      "+ [Light the stove] -> stove",
      "+ [Wait] -> stove",
      "=== stove ===",
      "The stove glows.",
      "The room warms.",
      "+ [Sit] -> END",
    ].join("\n"),
  );
  const make = (
    storage: StubStorage,
  ): { store: SaveStore; deps: { store: SaveStore; loadStory: () => Promise<string> } } => {
    const store = new SaveStore({ storage, key: "k", buildIds: { en: "e", hu: "h" } });
    return { store, deps: { store, loadStory: () => Promise.resolve(SRC) } };
  };
  const settle = (): Promise<void> => new Promise((res) => setTimeout(res, 15));

  it("closed on a choice: reopening shows the same options alone", async () => {
    const storage = new StubStorage();
    const { deps } = make(storage);
    const flow = await SaveFlow.newGame(deps, "en", "normal");
    const vm = new StoryViewModel({ onChange: () => undefined, now: () => 0 });
    vm.attach(flow);
    await settle();
    const first = vm.state.screen;
    expect(first.kind).toBe("choice");
    const booted = await SaveFlow.boot(deps);
    if (booted.kind !== "resume") throw new Error("no resume");
    const vm2 = new StoryViewModel({ onChange: () => undefined, now: () => 0 });
    vm2.attach(booted.flow, booted.step);
    expect(vm2.state.screen.kind).toBe("choice");
    if (vm2.state.screen.kind === "choice" && first.kind === "choice") {
      expect(vm2.state.screen.options).toEqual(first.options);
      expect(vm2.state.screen.text).toBeUndefined();
    }
  });

  it("closed during the reaction: reopening plays it from its first line, no choice again", async () => {
    const storage = new StubStorage();
    const { deps } = make(storage);
    const flow = await SaveFlow.newGame(deps, "en", "normal");
    const c = flow.choose.bind(flow);
    flow.choose = async (i) => {
      await c(i);
      storage.holdOn.add("set");
    };
    let t = 0;
    const vm = new StoryViewModel({ onChange: () => undefined, now: () => t });
    vm.attach(flow);
    await settle();
    t += 1000;
    vm.pick(1);
    await settle();
    await new Promise((res) => setTimeout(res, STORAGE_WAIT_MS + 50));
    expect(vm.state.screen).toEqual({ kind: "line", text: "The stove glows." });
    const booted = await SaveFlow.boot(deps);
    if (booted.kind !== "resume") throw new Error("no resume");
    const vm2 = new StoryViewModel({ onChange: () => undefined, now: () => t });
    vm2.attach(booted.flow, booted.step);
    await settle();
    await new Promise((res) => setTimeout(res, STORAGE_WAIT_MS + 50));
    expect(vm2.state.screen).toEqual({ kind: "line", text: "The stove glows." });
  });
});

describe("AC 13: slow or hanging storage", () => {
  it("stays busy and silent up to the bound, then the story goes on; no loading screen kind", async () => {
    vi.useFakeTimers();
    const storage = new StubStorage();
    const store = new SaveStore({ storage, key: "k", buildIds: { en: "e", hu: "h" } });
    const src = compileInk(["Cold.", "+ [Go] -> END"].join("\n"));
    const flow = await SaveFlow.newGame(
      { store, loadStory: () => Promise.resolve(src) },
      "en",
      "normal",
    );
    storage.holdOn.add("set");
    const states: StoryViewState[] = [];
    const vm = new StoryViewModel({ onChange: (s) => states.push(s), now: () => 0 });
    vm.attach(flow);
    await vi.advanceTimersByTimeAsync(STORAGE_WAIT_MS - 100);
    expect(vm.state.busy).toBe(true);
    expect(vm.state.screen.kind).toBe("blank");
    await vi.advanceTimersByTimeAsync(200);
    expect(vm.state.busy).toBe(false);
    expect(vm.state.screen.kind).toBe("choice");
    const allowed = new Set(["blank", "line", "choice", "trigger", "end"]);
    for (const s of states) expect(allowed.has(s.screen.kind)).toBe(true);
  });
});

describe("AC 14: dead end and failing call", () => {
  it("a throwing next() on a new game logs, shows nothing and does not freeze", async () => {
    const r = viewRig();
    r.flow.script.push(new Error("damaged story"));
    r.vm.attach(r.flow);
    await flush();
    expect(r.errors).toHaveLength(1);
    expect(r.vm.state.screen.kind).toBe("blank");
    expect(r.vm.state.busy).toBe(false);
    expect(JSON.stringify(r.states)).not.toContain("damaged story");
  });

  it("a failing next() after a pick restores the options; a retry re-runs only next()", async () => {
    const r = viewRig();
    r.flow.script.push(withChoices(["Q"], ["a", "b"]), new Error("boom"), step(["Reaction."]));
    r.vm.attach(r.flow);
    await flush();
    await r.pick(1);
    expect(r.errors).toHaveLength(1);
    expect(r.vm.state.busy).toBe(false);
    expect(r.vm.state.screen.kind).toBe("choice");
    expect(JSON.stringify(r.states)).not.toContain("boom");
    await r.pick(0);
    expect(r.flow.calls).toEqual(["next", "choose:1", "next", "next"]);
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Reaction." });
  });

  it("a choose() that throws synchronously logs and re-enables the options", async () => {
    const r = viewRig();
    r.flow.chooseThrows = new Error("rejected pick");
    r.flow.script.push(withChoices(["Q"], ["a", "b"]));
    r.vm.attach(r.flow);
    await flush();
    await r.pick(0);
    expect(r.errors).toHaveLength(1);
    expect(r.vm.state.busy).toBe(false);
    expect(r.vm.state.screen.kind).toBe("choice");
    r.flow.chooseThrows = null;
    r.flow.script.push(step(["R."]));
    await r.pick(0);
    expect(r.flow.count("choose")).toBe(2);
    expect(hasScreenText(r.vm.state)).toBe("R.");
  });

  it("a failing accept() keeps the last line and the continue re-runs accept", async () => {
    const r = viewRig();
    r.flow.script.push(trigger(["Lead."]), new Error("bad accept"), step(["After."]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    expect(r.errors).toHaveLength(1);
    expect(r.vm.state.busy).toBe(false);
    expect(r.vm.state.screen).toEqual({ kind: "line", text: "Lead." });
    await r.go();
    expect(r.flow.calls).toEqual(["next", "accept:fair", "accept:fair"]);
    expect(hasScreenText(r.vm.state)).toBe("After.");
  });

  it("an empty step from next() is treated as a failing call", async () => {
    const r = viewRig();
    r.flow.script.push(step(["A", "B"]), withChoices([], ["x"]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    await r.go();
    expect(r.vm.state.screen.kind).toBe("choice");
    r.flow.script.push(step([]));
    await r.pick(0);
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.vm.state.busy).toBe(false);
  });

  it("an empty step from accept() is treated as a failing call", async () => {
    const r = viewRig();
    r.flow.script.push(trigger([]), step([]));
    r.vm.attach(r.flow);
    await flush();
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.vm.state.busy).toBe(false);
  });
});

describe("AC 15: tags", () => {
  it("scene follows the tag of the line on show (#18), not the step end", async () => {
    const r = viewRig();
    r.flow.script.push(step([line("A", "scene: cabin"), "B"]), step([line("C", "scene: loft")]));
    r.flow.scene = "loft";
    r.vm.attach(r.flow);
    await flush();
    expect(r.vm.state.scene).toBe("cabin");
    await r.go();
    expect(r.vm.state.scene).toBe("cabin");
    await r.go();
    expect(r.vm.state.scene).toBe("loft");
  });

  it("a resume shows the saved header scene (flow.scene) before any new tag", async () => {
    const r = viewRig();
    r.flow.scene = "cabin";
    r.vm.attach(r.flow, withChoices(["C"], ["x"]));
    await flush();
    expect(r.vm.state.scene).toBe("cabin");
  });

  it("no tag text in any screen", async () => {
    const r = viewRig();
    r.flow.script.push(
      step([
        line(
          "Hello.",
          "scene: cabin",
          "pov: mira",
          "cutscene: intro",
          "tutorial: t1",
          "speaker: x",
        ),
      ]),
    );
    r.vm.attach(r.flow);
    await flush();
    expect(JSON.stringify(r.vm.state.screen)).toBe('{"kind":"line","text":"Hello."}');
  });
});

describe("AC 17: the new UI string, both languages", () => {
  it("story.choices.label is 'Your choice' / 'A te választásod'", () => {
    expect((en as Record<string, string>)["story.choices.label"]).toBe("Your choice");
    expect((hu as Record<string, string>)["story.choices.label"]).toBe("A te választásod");
  });

  it("the reused strings still exist", () => {
    for (const k of ["story.continue", "story.end"]) {
      expect((en as Record<string, string>)[k]).toBeTruthy();
      expect((hu as Record<string, string>)[k]).toBeTruthy();
    }
  });
});
