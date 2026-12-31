import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { characterLook, LOOKS, type Look } from "../src/game/character-look";
import { MinigameHandoff } from "../src/game/minigame-handoff";
import { stubHost, stubMode, stubModule, stubRegistry } from "./helpers/minigame-stubs";
import { flush, line, step, viewRig } from "./helpers/story-view-rig";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** Story values that give a look. */
function values(look: Look): { warmth: number; hope: number; trust: number } {
  for (let warmth = 0; warmth <= 10; warmth++) {
    for (let hope = 0; hope <= 10; hope++) {
      for (let trust = 0; trust <= 10; trust++) {
        if (characterLook(warmth, hope, trust) === look) return { warmth, hope, trust };
      }
    }
  }
  throw new Error("no values for " + look);
}

function make(): {
  r: ReturnType<typeof viewRig>;
  h: MinigameHandoff;
  mod: ReturnType<typeof stubModule>;
  looks: unknown[];
} {
  const mod = stubModule();
  const h = new MinigameHandoff({
    registry: stubRegistry({ fire: mod }),
    modeSource: stubMode("easy"),
    host: () => stubHost(),
    onChange: () => {},
  });
  const looks: unknown[] = [];
  const r = viewRig({
    onTrigger: (ctx) => {
      looks.push((ctx as { look?: unknown }).look);
      h.onTrigger(ctx);
    },
  });
  return { r, h, mod, looks };
}

const trig = (lines: Parameters<typeof step>[0]): ReturnType<typeof step> =>
  step(lines, { minigame: "fire", checkpoint: "{}" });
const cast = (text: string, look: Look): ReturnType<typeof line> => ({
  ...line(text, "scene: cabin", "cast: mira"),
  vars: values(look),
});

describe("#21 AC 11: the round gets the look of the held cast", () => {
  it.each(LOOKS)("%s", async (look) => {
    const g = make();
    g.r.flow.script.push(trig([cast("Lead.", look)]));
    g.r.vm.attach(g.r.flow);
    await flush();
    await g.r.go();
    expect(g.looks).toEqual([look]);
    expect(g.mod.rounds[0]?.input).toEqual({ id: "fire", params: { look } });
  });
  it("is not read anew from the numbers at the round start", async () => {
    const g = make();
    const later = { ...line("Kneels."), vars: values("mended") };
    g.r.flow.script.push(trig([cast("In the cabin.", "gaunt"), later]));
    g.r.vm.attach(g.r.flow);
    await flush();
    await g.r.go();
    await g.r.go();
    expect(g.mod.rounds[0]?.input.params).toEqual({ look: "gaunt" });
  });
  it("with no cast yet it is worn", async () => {
    const g = make();
    g.r.flow.script.push(trig(["Lead."]));
    g.r.vm.attach(g.r.flow);
    await flush();
    await g.r.go();
    expect(g.mod.rounds[0]?.input.params).toEqual({ look: "worn" });
  });
  it("Retry has the same look", async () => {
    const g = make();
    g.r.flow.script.push(trig([cast("Lead.", "mended")]));
    g.r.vm.attach(g.r.flow);
    await flush();
    await g.r.go();
    g.mod.rounds[0]?.ready();
    g.mod.rounds[0]?.resolve({ band: "poor" });
    await flush();
    g.h.act("retry");
    expect(g.mod.rounds[1]?.input.params).toEqual({ look: "mended" });
  });
  it("AC 7: after a reload it is the saved look", async () => {
    const g = make();
    Object.assign(g.r.flow, { held: { cast: ["mira"], look: "mended", scene: "cabin" } });
    g.r.vm.attach(g.r.flow, trig(["Lead."]));
    await flush();
    expect(g.looks).toEqual(["mended"]);
    expect(g.mod.rounds[0]?.input.params).toEqual({ look: "mended" });
  });
});
