import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MinigameHandoff, type HandoffState } from "../src/game/minigame-handoff";
import type { GameMode } from "../src/minigames/types";
import { START_TIMEOUT_MS } from "../src/minigames/session";
import {
  stubHost,
  stubMode,
  stubModule,
  stubRegistry,
  type StubModule,
  type StubRound,
} from "./helpers/minigame-stubs";
import { flush, step, trigger, viewRig, type ViewRig } from "./helpers/story-view-rig";

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  warn.mockRestore();
});

interface Rig {
  r: ViewRig;
  h: MinigameHandoff;
  mod: StubModule;
  mode: ReturnType<typeof stubMode>;
  states: HandoffState[];
  errors: unknown[];
  hostCalls: () => number;
}

function make(initial: GameMode = "normal", withModule = true, mod = stubModule()): Rig {
  const mode = stubMode(initial);
  const states: HandoffState[] = [];
  const errors: unknown[] = [];
  let hostCalls = 0;
  const h = new MinigameHandoff({
    registry: stubRegistry(withModule ? { fire: mod } : {}),
    modeSource: mode,
    host: () => {
      hostCalls += 1;
      return stubHost();
    },
    onChange: (s) => states.push(s),
    logError: (e) => errors.push(e),
  });
  const r = viewRig({ onTrigger: h.onTrigger });
  return { r, h, mod, mode, states, errors, hostCalls: () => hostCalls };
}

async function arrive(g: Rig, lead = ["Lead."]): Promise<void> {
  g.r.flow.script.push(trigger(lead));
  g.r.vm.attach(g.r.flow);
  await flush();
  if (lead.length > 0) await g.r.go();
}
const round = (g: Rig, n = g.mod.rounds.length - 1): StubRound => {
  const x = g.mod.rounds[n];
  if (!x) throw new Error("no round " + n);
  return x;
};
async function band(g: Rig, b: string): Promise<void> {
  round(g).ready();
  round(g).resolve({ band: b });
  await flush();
}

describe("#61 AC 1: order at a trigger", () => {
  it("no session, no host, no play while the lead-in line shows; they start after the last Continue", async () => {
    const g = make();
    g.r.flow.script.push(trigger(["One.", "Two."]));
    g.r.vm.attach(g.r.flow);
    await flush();
    await g.r.go();
    expect(g.mod.calls).toBe(0);
    expect(g.hostCalls()).toBe(0);
    await g.r.go();
    expect(g.mod.calls).toBe(1);
    expect(g.hostCalls()).toBe(1);
    expect(g.h.state.phase).toBe("waiting");
  });
  it("a double tap on the last Continue creates one session", async () => {
    const g = make();
    g.r.flow.script.push(trigger(["Lead."]));
    g.r.vm.attach(g.r.flow);
    await flush();
    g.r.pastGuard();
    g.r.vm.continue();
    g.r.vm.continue();
    await flush();
    expect(g.mod.calls).toBe(1);
    expect(g.hostCalls()).toBe(1);
  });
  it("zero lead-in lines create the session at arrival", async () => {
    const g = make();
    await arrive(g, []);
    expect(g.mod.calls).toBe(1);
  });
  it("starts idle", () => {
    expect(make().h.state.phase).toBe("idle");
  });
});

describe("#61 AC 2 and 3: host area and round running", () => {
  it("host is invisible until ready, then visible; focus moves to the host on ready", async () => {
    const g = make();
    await arrive(g);
    expect(g.h.state.hostVisible).toBe(false);
    expect(g.h.state.focus).not.toBe("host");
    const seq = g.h.state.seq;
    round(g).ready();
    await flush();
    expect(g.h.state.phase).toBe("playing");
    expect(g.h.state.hostVisible).toBe(true);
    expect(g.h.state.focus).toBe("host");
    expect(g.h.state.seq).toBe(seq + 1);
  });
  it("no host ever shows with no module registered, and the story goes on with fair", async () => {
    const g = make("normal", false);
    g.r.flow.script.push(trigger(["Lead."]), step(["After."]));
    g.r.vm.attach(g.r.flow);
    await flush();
    await g.r.go();
    await flush();
    expect(g.states.some((s) => s.hostVisible)).toBe(false);
    expect(g.r.flow.calls).toContain("accept:fair");
    expect(g.r.vm.state.screen).toEqual({ kind: "line", text: "After." });
  });
  it("while the round runs there are no actions and the story screen is the trigger screen", async () => {
    const g = make();
    await arrive(g);
    round(g).ready();
    await flush();
    expect(g.h.state.actions).toEqual([]);
    expect(g.r.vm.state.screen.kind).toBe("trigger");
  });
});

describe("#61 AC 4: band shown", () => {
  it("Normal offers Continue only", async () => {
    const g = make("normal");
    await arrive(g);
    await band(g, "good");
    expect(g.h.state.phase).toBe("result");
    expect(g.h.state.actions).toEqual(["continue"]);
    expect(g.h.state.hostVisible).toBe(true);
  });
  it("Easy offers Retry then Continue", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "good");
    expect(g.h.state.actions).toEqual(["retry", "continue"]);
  });
  it("focus stays on the host when the band shows (no move)", async () => {
    const g = make("easy");
    await arrive(g);
    round(g).ready();
    await flush();
    const seq = g.h.state.seq;
    round(g).resolve({ band: "fair" });
    await flush();
    expect(g.h.state.seq).toBe(seq);
  });
  it("a mode change mid-round changes nothing for this session", async () => {
    const g = make("normal");
    await arrive(g);
    g.mode.set("easy");
    await band(g, "good");
    expect(g.h.state.actions).toEqual(["continue"]);
  });
  it("a mode change with the band shown changes neither the buttons nor the next round", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "poor");
    g.mode.set("normal");
    expect(g.h.state.actions).toEqual(["retry", "continue"]);
    g.h.act("retry");
    expect(round(g).mode).toBe("easy");
  });
});

describe("#61 AC 5: Continue and Retry", () => {
  it("Continue calls flow.accept once with the band, even on a double tap; busy while pending", async () => {
    const g = make();
    await arrive(g);
    await band(g, "good");
    g.r.flow.script.push();
    g.h.act("continue");
    g.h.act("continue");
    await flush();
    expect(g.r.flow.calls.filter((c) => c.startsWith("accept"))).toEqual(["accept:good"]);
    expect(g.h.state.busy).toBe(true);
    await g.r.flow.answer("accept", step(["After."]));
    expect(g.r.vm.state.screen).toEqual({ kind: "line", text: "After." });
    expect(g.h.state.phase).toBe("idle");
    expect(g.h.state.hostVisible).toBe(false);
  });
  it("the host stays (band visible) while accept is pending", async () => {
    const g = make();
    await arrive(g);
    await band(g, "good");
    g.h.act("continue");
    await flush();
    expect(g.h.state.hostVisible).toBe(true);
  });
  it("Retry starts a new round with the same input and mode; a double tap starts one round", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "poor");
    g.h.act("retry");
    g.h.act("retry");
    await flush();
    expect(g.mod.calls).toBe(2);
    expect(round(g, 1).input).toEqual(round(g, 0).input);
    expect(round(g, 1).mode).toBe("easy");
    expect(g.h.state.actions).toEqual([]);
    expect(g.h.state.hostVisible).toBe(false);
  });
  it("the round counter goes up so the view clears the host", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "poor");
    const before = g.h.state.round;
    g.h.act("retry");
    expect(g.h.state.round).toBe(before + 1);
  });
  it("focus goes back to the host after Retry (on ready of the new round)", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "poor");
    g.h.act("retry");
    const seq = g.h.state.seq;
    round(g).ready();
    await flush();
    expect(g.h.state.focus).toBe("host");
    expect(g.h.state.seq).toBeGreaterThan(seq);
  });
  it("the last band is the one accepted, even if worse", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "good");
    g.h.act("retry");
    await band(g, "poor");
    g.h.act("continue");
    await flush();
    expect(g.r.flow.calls.filter((c) => c.startsWith("accept"))).toEqual(["accept:poor"]);
  });
  it("Retry is not offered in Normal", async () => {
    const g = make("normal");
    await arrive(g);
    await band(g, "good");
    g.h.act("retry");
    await flush();
    expect(g.mod.calls).toBe(1);
  });
  it("act does nothing when idle", () => {
    const g = make();
    expect(() => g.h.act("continue")).not.toThrow();
    expect(g.r.flow.calls).toEqual([]);
  });
});

describe("#61 AC 7: a round that cannot run", () => {
  it("a band, then two failed rounds: that band is accepted, nothing shown for the failures", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "poor");
    g.h.act("retry");
    round(g).reject(new Error("x"));
    await flush();
    round(g).reject(new Error("y"));
    await flush();
    expect(g.r.flow.calls).toContain("accept:poor");
    expect(g.r.flow.calls).not.toContain("accept:fair");
  });
  it("no ready within 10 s twice: silent fair, host never visible", async () => {
    vi.useFakeTimers();
    const g = make();
    g.r.flow.script.push(trigger([]), step(["After."]));
    g.r.vm.attach(g.r.flow);
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
    expect(g.r.flow.calls).toContain("accept:fair");
    expect(g.states.some((s) => s.hostVisible)).toBe(false);
  });
});

describe("#61 AC 8: settings during a trigger", () => {
  it("setPaused reaches module.setPaused and is reflected in the state", async () => {
    const g = make();
    await arrive(g);
    round(g).ready();
    g.h.setPaused(true);
    expect(g.mod.pauses).toEqual([true]);
    expect(g.h.state.paused).toBe(true);
    g.h.setPaused(false);
    expect(g.mod.pauses).toEqual([true, false]);
  });
  it("act is ignored while paused; nothing is written; works again after close", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "good");
    g.h.setPaused(true);
    g.h.act("continue");
    g.h.act("retry");
    await flush();
    expect(g.r.flow.count("accept")).toBe(0);
    expect(g.mod.calls).toBe(1);
    g.h.setPaused(false);
    g.h.act("continue");
    await flush();
    expect(g.r.flow.count("accept")).toBe(1);
  });
});

describe("#61 AC 9: resume at a trigger", () => {
  it("a reload with the trigger shape (lines []) starts a round at once, reading the then-current mode", async () => {
    const g = make("normal");
    g.mode.set("easy");
    g.r.vm.attach(g.r.flow, trigger([], "fire"));
    await flush();
    expect(g.mod.calls).toBe(1);
    expect(round(g).mode).toBe("easy");
    expect(g.r.handled[0]?.resumed).toBe(true);
  });
  it("a reload onto an ordinary step starts no round", async () => {
    const g = make();
    g.r.vm.attach(g.r.flow, step(["Already past."]));
    await flush();
    expect(g.mod.calls).toBe(0);
    expect(g.h.state.phase).toBe("idle");
  });
  it("a reload onto a saved choice stop (lines []) starts no round", async () => {
    const g = make();
    g.r.vm.attach(g.r.flow, step([], { choices: [{ index: 0, text: "A" }] }));
    await flush();
    expect(g.mod.calls).toBe(0);
  });
});

describe("#61 AC 10: teardown", () => {
  it("detach during a round abandons the session; a late result writes nothing", async () => {
    const g = make();
    await arrive(g);
    round(g).ready();
    g.r.vm.detach();
    await flush();
    expect(round(g).host?.signal.aborted).toBe(true);
    expect(g.h.state.phase).toBe("idle");
    round(g).resolve({ band: "good" });
    await flush();
    expect(g.r.flow.count("accept")).toBe(0);
    expect(g.h.state.hostVisible).toBe(false);
  });
  it("detach with a band shown removes the host and buttons; act then does nothing", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "good");
    g.r.vm.detach();
    await flush();
    expect(g.h.state.hostVisible).toBe(false);
    expect(g.h.state.actions).toEqual([]);
    g.h.act("continue");
    expect(g.r.flow.count("accept")).toBe(0);
  });
  it("a late accept result after detach renders nothing", async () => {
    const g = make();
    await arrive(g);
    await band(g, "good");
    g.h.act("continue");
    await flush();
    g.r.vm.detach();
    const seen = g.r.states.length;
    await g.r.flow.answer("accept", step(["Late."]));
    expect(g.r.states.length).toBe(seen);
    expect(g.h.state.phase).toBe("idle");
  });
  it("a resume replacing the flow (attach again) abandons the old session too", async () => {
    const g = make();
    await arrive(g);
    round(g).ready();
    g.r.vm.attach(g.r.flow, step(["Else."]));
    await flush();
    expect(round(g, 0).host?.signal.aborted).toBe(true);
    round(g, 0).resolve({ band: "good" });
    await flush();
    expect(g.r.flow.count("accept")).toBe(0);
  });
});

describe("#61 AC 11: a failing accept", () => {
  it("holds the band: Continue only, each press accepts the same band, error only to logError", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "poor");
    g.r.flow.script.push(new Error("save 1"), new Error("save 2"), step(["After."]));
    g.h.act("continue");
    await flush();
    expect(g.h.state.phase).toBe("held");
    expect(g.h.state.actions).toEqual(["continue"]);
    expect(g.h.state.hostVisible).toBe(true);
    expect(g.h.state.busy).toBe(false);
    g.h.act("continue");
    await flush();
    expect(g.h.state.phase).toBe("held");
    g.h.act("continue");
    await flush();
    expect(g.r.flow.calls.filter((c) => c.startsWith("accept"))).toEqual([
      "accept:poor",
      "accept:poor",
      "accept:poor",
    ]);
    expect(g.r.errors.map((e) => (e as Error).message)).toEqual(["save 1", "save 2"]);
    expect(g.errors).toEqual([]);
    expect(g.h.state.phase).toBe("idle");
    expect(g.r.vm.state.screen).toEqual({ kind: "line", text: "After." });
  });
  it("Retry is not offered after a failed Continue", async () => {
    const g = make("easy");
    await arrive(g);
    await band(g, "good");
    g.r.flow.script.push(new Error("x"));
    g.h.act("continue");
    await flush();
    g.h.act("retry");
    await flush();
    expect(g.mod.calls).toBe(1);
  });
  it("focus goes to the host when held", async () => {
    const g = make();
    await arrive(g);
    await band(g, "good");
    g.r.flow.script.push(new Error("x"));
    g.h.act("continue");
    await flush();
    expect(g.h.state.focus).toBe("host");
  });
  it("a failing accept after a silent fallback (no band shown) is held with no host", async () => {
    const g = make("normal", false);
    g.r.flow.script.push(trigger([]), new Error("x"));
    g.r.vm.attach(g.r.flow);
    await flush();
    await flush();
    expect(g.h.state.phase).toBe("held");
    expect(g.h.state.hostVisible).toBe(false);
    expect(g.h.state.actions).toEqual(["continue"]);
  });
});

describe("#61: the handler never reads step.lines", () => {
  it("works with lines [] (reload) and with lead-in lines alike", async () => {
    const g = make();
    g.r.vm.attach(g.r.flow, trigger([], "fire"));
    await flush();
    expect(g.mod.calls).toBe(1);
  });
});
