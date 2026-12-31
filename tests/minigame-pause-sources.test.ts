import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MinigameHandoff } from "../src/game/minigame-handoff";
import { watchAway } from "../src/platform/visibility";
import { stubHost, stubMode, stubModule, stubRegistry } from "./helpers/minigame-stubs";
import { stubDom } from "./helpers/round-dom";
import { flush, trigger, viewRig } from "./helpers/story-view-rig";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Source = "panel" | "hidden" | "blur";
const SOURCES: Source[] = ["panel", "hidden", "blur"];

async function playing(mode: "easy" | "normal" = "easy"): Promise<{
  h: MinigameHandoff;
  mod: ReturnType<typeof stubModule>;
  start(): Promise<void>;
}> {
  const mod = stubModule();
  const h = new MinigameHandoff({
    registry: stubRegistry({ fire: mod }),
    modeSource: stubMode(mode),
    host: () => stubHost(),
    onChange: () => {},
  });
  const r = viewRig({ onTrigger: h.onTrigger });
  r.flow.script.push(trigger(["Lead."]));
  const start = async (): Promise<void> => {
    r.vm.attach(r.flow);
    await flush();
    await r.go();
  };
  return { h, mod, start };
}

describe("#21 AC 3: the glue combines the pause sources", () => {
  const orders: [Source, Source, Source][] = [
    ["panel", "hidden", "blur"],
    ["panel", "blur", "hidden"],
    ["hidden", "panel", "blur"],
    ["hidden", "blur", "panel"],
    ["blur", "panel", "hidden"],
    ["blur", "hidden", "panel"],
  ];

  it.each(SOURCES)("%s alone pauses and resumes", async (source) => {
    const g = await playing();
    await g.start();
    g.h.setPauseSource(source, true);
    g.h.setPauseSource(source, false);
    expect(g.mod.pauses).toEqual([true, false]);
  });
  it("stays paused while any one is on, in every order of overlap", async () => {
    for (const on of orders) {
      for (const off of orders) {
        const g = await playing();
        await g.start();
        for (const s of on) g.h.setPauseSource(s, true);
        expect(g.mod.pauses, `${on} then ${off}`).toEqual([true]);
        g.h.setPauseSource(off[0], false);
        g.h.setPauseSource(off[1], false);
        expect(g.mod.pauses, `${on} then ${off}`).toEqual([true]);
        g.h.setPauseSource(off[2], false);
        expect(g.mod.pauses, `${on} then ${off}`).toEqual([true, false]);
      }
    }
  });
  it("says nothing when a source repeats or ends without having begun", async () => {
    const g = await playing();
    await g.start();
    g.h.setPauseSource("blur", false);
    g.h.setPauseSource("hidden", true);
    g.h.setPauseSource("hidden", true);
    expect(g.mod.pauses).toEqual([true]);
  });
  it("a round that starts while a source is on starts paused", async () => {
    const g = await playing();
    g.h.setPauseSource("hidden", true);
    await g.start();
    expect(g.mod.pauses).toEqual([true]);
  });
  it("setPaused still means the panel", async () => {
    const g = await playing();
    await g.start();
    g.h.setPauseSource("blur", true);
    g.h.setPaused(true);
    g.h.setPauseSource("blur", false);
    expect(g.mod.pauses).toEqual([true]);
    g.h.setPaused(false);
    expect(g.mod.pauses).toEqual([true, false]);
  });
  it("state.paused is the panel only, so switching windows keeps the result buttons", async () => {
    const g = await playing("normal");
    await g.start();
    g.mod.rounds[0]?.ready();
    g.mod.rounds[0]?.resolve({ band: "good" });
    await flush();
    g.h.setPauseSource("blur", true);
    g.h.setPauseSource("hidden", true);
    expect(g.h.state.paused).toBe(false);
    g.h.setPauseSource("panel", true);
    expect(g.h.state.paused).toBe(true);
    g.h.setPauseSource("panel", false);
    expect(g.h.state.paused).toBe(false);
  });
});

describe("#21 AC 3: watchAway reports a hidden page and a lost window focus", () => {
  function watch(hiddenAtStart = false): {
    dom: ReturnType<typeof stubDom>;
    log: string[];
    stop: () => void;
    hide(v: boolean): void;
  } {
    const dom = stubDom();
    const doc = dom.document as unknown as { hidden: boolean };
    doc.hidden = hiddenAtStart;
    const log: string[] = [];
    const stop = watchAway({
      onHidden: (on) => log.push("hidden " + on),
      onBlur: (on) => log.push("blur " + on),
    });
    return {
      dom,
      log,
      stop,
      hide(v) {
        doc.hidden = v;
        dom.document.fire("visibilitychange");
      },
    };
  }
  const last = (log: string[], what: string): string | undefined =>
    log.filter((x) => x.startsWith(what)).pop();

  it("a page that is already hidden is reported at the start", () => {
    expect(watch(true).log).toContain("hidden true");
    expect(watch(false).log).not.toContain("hidden true");
  });
  it("follows visibilitychange both ways", () => {
    const w = watch();
    w.hide(true);
    expect(last(w.log, "hidden")).toBe("hidden true");
    w.hide(false);
    expect(last(w.log, "hidden")).toBe("hidden false");
  });
  it("follows blur and focus of the window", () => {
    const w = watch();
    w.dom.window.fire("blur");
    expect(last(w.log, "blur")).toBe("blur true");
    w.dom.window.fire("focus");
    expect(last(w.log, "blur")).toBe("blur false");
  });
  it.each(["pointerdown", "keydown"])(
    "a %s on the window ends blur after a missed focus",
    (type) => {
      const w = watch();
      w.dom.window.fire("blur");
      w.dom.window.fire(type, { key: " " });
      expect(last(w.log, "blur")).toBe("blur false");
    },
  );
  it("stop removes every listener", () => {
    const w = watch();
    w.stop();
    w.log.length = 0;
    w.hide(true);
    w.dom.window.fire("blur");
    w.dom.window.fire("focus");
    expect(w.log).toEqual([]);
  });
});

describe("#21 AC 3 and 4: main.ts wires the pause sources and the result gate", () => {
  const main = readFileSync("src/main.ts", "utf8");
  it("watches for a hidden page and a lost focus", () => {
    expect(main).toMatch(/watchAway\(/u);
    expect(main).toMatch(/setPauseSource\(\s*"hidden"/u);
    expect(main).toMatch(/setPauseSource\(\s*"blur"/u);
  });
  it("gives the minigame host a result gate", () => {
    expect(main).toMatch(/createResultGate\(/u);
  });
});
