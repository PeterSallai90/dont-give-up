import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MinigameHandoff, type HandoffState } from "../src/game/minigame-handoff";
import { mountStoryScreen } from "../src/ui/story-screen";
import { stubHost, stubMode, stubModule, stubRegistry } from "./helpers/minigame-stubs";
import { flush, step, trigger, viewRig } from "./helpers/story-view-rig";

// #121 AC 8: after a reload during a round (or its result) there is no line to show, so the story
// box is hidden (data-blank), no line is replayed, and the box comes back with the first line
// after the round. The real view model, handoff and story screen on a fake DOM.

class FakeEl {
  className = "";
  textContent = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  disabled = false;
  inert = false;
  dataset: Record<string, string> = {};
  style = { setProperty: vi.fn(), removeProperty: vi.fn() };
  children: FakeEl[] = [];
  attrs = new Map<string, string>();
  constructor(readonly tag: string) {}
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string): boolean {
    return this.attrs.has(k);
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  toggleAttribute(k: string, on: boolean): void {
    if (on) this.attrs.set(k, "");
    else this.attrs.delete(k);
  }
  append(...c: FakeEl[]): void {
    this.children.push(...c);
  }
  prepend(...c: FakeEl[]): void {
    this.children.unshift(...c);
  }
  replaceChildren(...c: FakeEl[]): void {
    this.children = [...c];
  }
  remove(): void {}
  focus(): void {}
  addEventListener(): void {}
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
  querySelectorAll(sel: string): FakeEl[] {
    return sel === "button" ? this.all().filter((e) => e.tag === "button") : [];
  }
}

const observers: (() => void)[] = [];
beforeEach(() => {
  observers.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("document", {
    createElement: (tag: string) => new FakeEl(tag),
    createRange: () => ({
      selectNodeContents: () => {},
      getClientRects: () => [{ width: 90, top: 0 }],
    }),
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(cb: () => void) {
        observers.push(cb);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The app's wiring: view model to story screen, trigger seam to a stub minigame. */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig() {
  const mod = stubModule();
  const handoffStates: HandoffState[] = [];
  const h = new MinigameHandoff({
    registry: stubRegistry({ fire: mod }),
    modeSource: stubMode("easy"),
    host: () => stubHost(),
    onChange: (s) => handoffStates.push(s),
    logError: () => {},
  });
  const game = viewRig({ onTrigger: h.onTrigger });
  const root = new FakeEl("div");
  const focusGear = vi.fn();
  const ui = mountStoryScreen(root as never, game.vm, focusGear);
  let shown = 0;
  /** Renders every state the view model emitted since the last call. */
  const render = (): void => {
    for (const s of game.states.slice(shown)) ui.update(s);
    shown = game.states.length;
  };
  const find = (cls: string): FakeEl => {
    const f = root.all().find((e) => e.className.split(/\s+/u).includes(cls));
    if (!f) throw new Error("no ." + cls);
    return f;
  };
  const box = find("story-screen__box");
  const line = find("story-screen__line");
  const blank = (): boolean => box.hasAttribute("data-blank");
  const visible = (): string => (line.hidden ? "" : line.textContent);
  const resume = (lines: string[]): void => {
    game.vm.attach(game.flow, trigger(lines));
    render();
  };
  return { game, h, mod, ui, find, render, blank, visible, line, resume, focusGear };
}

describe("#121 AC 8: a reload during a round shows no empty box", () => {
  it.each([
    ["during a round", ["Light the stove."]],
    ["during a lead-in line", ["She opens the stove door.", "Light the stove."]],
  ])("%s: the box is hidden and no line is replayed", (_name, lines) => {
    const r = rig();
    r.resume(lines);
    expect(r.game.handled.map((x) => x.resumed)).toEqual([true]);
    expect(r.blank()).toBe(true);
    expect(r.line.textContent).toBe("");
    expect(r.line.hidden).toBe(true);
    expect(r.find("story-screen__continue").hidden).toBe(true);
    expect(r.find("story-screen__choices").hidden).toBe(true);
    expect(r.game.flow.calls).toEqual([]);
  });
  it("stays hidden while playing, at the result and after a rotation or resize", async () => {
    const r = rig();
    r.resume(["Light the stove."]);
    r.mod.rounds[0]?.ready();
    for (const cb of observers) cb();
    expect(r.blank()).toBe(true);
    r.mod.rounds[0]?.resolve({ band: "good" });
    await flush();
    r.render();
    for (const cb of observers) cb();
    expect(r.h.state.phase).toBe("result");
    expect(r.blank()).toBe(true);
    expect(r.visible()).toBe("");
  });
  it("stays hidden while the result is being saved, and comes back with the next line", async () => {
    const r = rig();
    r.resume(["Light the stove."]);
    r.mod.rounds[0]?.ready();
    r.mod.rounds[0]?.resolve({ band: "good" });
    await flush();
    r.h.act("continue");
    await flush();
    r.render();
    expect(r.blank()).toBe(true);
    await r.game.flow.answer("accept", step(["The stove is warm."]));
    r.render();
    expect(r.blank()).toBe(false);
    expect(r.visible()).toBe("The stove is warm.");
  });
  it("focus still goes to the gear, as before (the screen is not the blank screen)", () => {
    const r = rig();
    r.resume(["Light the stove."]);
    expect(r.focusGear).toHaveBeenCalled();
  });
});

describe("#121 AC 8, 7: the box with a text is never hidden", () => {
  it("a trigger reached by playing keeps its line in the box", async () => {
    const r = rig();
    r.game.flow.script.push(trigger(["Light the stove."]));
    r.game.vm.attach(r.game.flow);
    await flush();
    r.render();
    await r.game.go();
    r.render();
    expect(r.game.vm.state.screen.kind).toBe("trigger");
    expect(r.blank()).toBe(false);
    expect(r.visible()).toBe("Light the stove.");
  });
  it("a trigger with no line at all, reached by playing, hides the box too", async () => {
    const r = rig();
    r.game.flow.script.push(trigger([]));
    r.game.vm.attach(r.game.flow);
    await flush();
    r.render();
    expect(r.game.vm.state.screen.kind).toBe("trigger");
    expect(r.blank()).toBe(true);
  });
});
