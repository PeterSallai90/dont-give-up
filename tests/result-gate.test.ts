import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MinigameHandoff, type HandoffState } from "../src/game/minigame-handoff";
import type { SessionAction } from "../src/minigames/session";
import { mountMinigameHost } from "../src/ui/minigame-host";
import { createResultGate, type ResultGate } from "../src/ui/result-gate";
import { RoundEl, stubDom } from "./helpers/round-dom";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The plan does not fix the argument order of `later`: this one takes both. */
function later(a: unknown, b: unknown): () => void {
  const fn = (typeof a === "function" ? a : b) as () => void;
  const ms = (typeof a === "number" ? a : b) as number;
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
}

function make(): { gate: ResultGate; target: RoundEl; changes: () => number } {
  const target = new RoundEl("window");
  const gate = createResultGate({
    now: () => Date.now(),
    later: later as never,
    target: target as never,
  });
  let changes = 0;
  gate.onChange(() => changes++);
  return { gate, target, changes: () => changes };
}

const pointer = { button: 0, isPrimary: true, pointerId: 1 };
const down = (t: RoundEl): unknown => t.fire("pointerdown", pointer);
const up = (t: RoundEl): unknown => t.fire("pointerup", pointer);
const key = (t: RoundEl, type: "keydown" | "keyup", k: string, repeat = false): unknown =>
  t.fire(type, { key: k, code: k === " " ? "Space" : k, repeat });
const wait = (ms: number): void => void vi.advanceTimersByTime(ms);

describe("#21 AC 4: the buttons arm 0.8 s after the result", () => {
  it("not before show, not at 799 ms, armed at 800 ms, with a change notice", () => {
    const { gate, changes } = make();
    wait(5000);
    expect(gate.armed).toBe(false);
    expect(gate.accepts()).toBe(false);
    gate.show();
    wait(799);
    expect(gate.armed).toBe(false);
    expect(gate.accepts()).toBe(false);
    const before = changes();
    wait(1);
    expect(gate.armed).toBe(true);
    expect(changes()).toBeGreaterThan(before);
  });
  it("a click with no press at all (screen reader) counts once armed", () => {
    const { gate } = make();
    gate.show();
    wait(800);
    expect(gate.accepts()).toBe(true);
  });
  it("a press that began after arming counts", () => {
    const { gate, target } = make();
    gate.show();
    wait(800);
    down(target);
    up(target);
    expect(gate.accepts()).toBe(true);
  });
  it.each(["pointerup", "pointercancel"])(
    "a pointer held from before the end arms only at its %s, and that press never counts",
    (end) => {
      const { gate, target, changes } = make();
      down(target);
      gate.show();
      wait(3000);
      expect(gate.armed).toBe(false);
      const before = changes();
      target.fire(end, pointer);
      expect(gate.armed).toBe(true);
      expect(changes()).toBeGreaterThan(before);
      expect(gate.accepts()).toBe(false);
    },
  );
  it.each([" ", "Enter"])("a held %j key from before the end never counts", (k) => {
    const { gate, target } = make();
    key(target, "keydown", k);
    gate.show();
    wait(1000);
    key(target, "keydown", k, true);
    expect(gate.armed).toBe(false);
    expect(gate.accepts()).toBe(false);
    key(target, "keyup", k);
    expect(gate.armed).toBe(true);
    expect(gate.accepts()).toBe(false);
    wait(1000);
    key(target, "keydown", k);
    expect(gate.accepts()).toBe(true);
  });
  it("a tap that began before 800 ms and ends after it does not count", () => {
    const { gate, target } = make();
    gate.show();
    wait(790);
    down(target);
    wait(20);
    up(target);
    expect(gate.armed).toBe(true);
    expect(gate.accepts()).toBe(false);
  });
  it("after such a press the next one counts, and so does a later screen reader click", () => {
    const { gate, target } = make();
    down(target);
    gate.show();
    wait(1000);
    up(target);
    wait(1000);
    expect(gate.accepts()).toBe(true);
    down(target);
    up(target);
    expect(gate.accepts()).toBe(true);
  });
  // macOS sends no keyup for Enter while Cmd is held.
  it.each([
    ["Meta", "metaKey"],
    ["Control", "ctrlKey"],
    ["Alt", "altKey"],
  ])("Enter with %s held and no keyup does not keep the buttons disarmed", (mod, flag) => {
    const { gate, target } = make();
    target.fire("keydown", { key: mod, [flag]: true, repeat: false });
    target.fire("keydown", { key: "Enter", code: "Enter", [flag]: true, repeat: false });
    target.fire("keyup", { key: mod, [flag]: false });
    gate.show();
    wait(800);
    expect(gate.armed).toBe(true);
    expect(gate.accepts()).toBe(true);
  });
  it("reset disarms, and the next show arms again after 0.8 s", () => {
    const { gate } = make();
    gate.show();
    wait(800);
    gate.reset();
    expect(gate.armed).toBe(false);
    gate.show();
    wait(799);
    expect(gate.armed).toBe(false);
    wait(1);
    expect(gate.armed).toBe(true);
  });
  it("reset before the time is up leaves no late arming", () => {
    const { gate } = make();
    gate.show();
    wait(400);
    gate.reset();
    wait(2000);
    expect(gate.armed).toBe(false);
  });
});

describe("#21 AC 4: the host buttons take input only when armed", () => {
  const BASE: HandoffState = {
    phase: "playing",
    hostVisible: true,
    actions: [],
    busy: false,
    paused: false,
    round: 1,
    focus: "keep",
    seq: 0,
  };
  const RESULT: Partial<HandoffState> = { phase: "result", actions: ["retry", "continue"] };

  function mount(): {
    set(p: Partial<HandoffState>): void;
    buttons(): RoundEl[];
    acts: SessionAction[];
    target: RoundEl;
  } {
    stubDom();
    const { gate, target } = make();
    const acts: SessionAction[] = [];
    const slot = new RoundEl("div");
    const view = mountMinigameHost(
      slot as unknown as HTMLElement,
      { act: (a: SessionAction) => void acts.push(a) } as Pick<MinigameHandoff, "act">,
      { focusGear: () => {}, focusStory: () => {} },
      gate,
    );
    let state = BASE;
    const set = (p: Partial<HandoffState>): void => {
      state = { ...state, ...p };
      view.update(state, false);
    };
    set({});
    const actions = slot.children[1] as RoundEl;
    return { set, buttons: () => actions.children as RoundEl[], acts, target };
  }
  const click = (b: RoundEl | undefined): unknown => b?.fire("click", { detail: 0 });

  it("disabled and deaf until 0.8 s after the result", () => {
    const h = mount();
    h.set(RESULT);
    expect(h.buttons()).toHaveLength(2);
    wait(799);
    expect(h.buttons().every((b) => b.disabled)).toBe(true);
    click(h.buttons()[1]);
    expect(h.acts).toEqual([]);
    wait(1);
    expect(h.buttons().every((b) => !b.disabled)).toBe(true);
    click(h.buttons()[1]);
    expect(h.acts).toEqual(["continue"]);
  });
  it("a press that was down at the end never activates them", () => {
    const h = mount();
    down(h.target);
    h.set(RESULT);
    wait(2000);
    up(h.target);
    click(h.buttons()[0]);
    expect(h.acts).toEqual([]);
  });
  it("after Retry the next result arms anew", () => {
    const h = mount();
    h.set(RESULT);
    wait(800);
    click(h.buttons()[0]);
    h.set({ phase: "waiting", hostVisible: false, actions: [], round: 2 });
    h.set({ phase: "playing", hostVisible: true });
    h.set(RESULT);
    expect(h.buttons().every((b) => b.disabled)).toBe(true);
    wait(800);
    expect(h.buttons().every((b) => !b.disabled)).toBe(true);
  });
  it("Continue held after a failed save stays armed", () => {
    const h = mount();
    h.set(RESULT);
    wait(800);
    h.set({ phase: "held", actions: ["continue"] });
    expect(h.buttons()[0]?.disabled).toBe(false);
    click(h.buttons()[0]);
    expect(h.acts).toEqual(["continue"]);
  });
  it("an open panel still disables armed buttons", () => {
    const h = mount();
    h.set(RESULT);
    wait(800);
    h.set({ paused: true });
    expect(h.buttons().every((b) => b.disabled)).toBe(true);
  });
});
