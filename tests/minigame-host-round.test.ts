import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MinigameHandoff, type HandoffState } from "../src/game/minigame-handoff";
import { mountMinigameHost } from "../src/ui/minigame-host";
import { stubHost, stubMode, stubModule, stubRegistry } from "./helpers/minigame-stubs";
import { flush, step, trigger, viewRig } from "./helpers/story-view-rig";

// #121 AC 1, 3: mountMinigameHost marks the stage (its slot) with data-round exactly while the
// host is visible; ui.css lays the round out only there. API:
//   data-round is on the slot exactly while the host is visible, and destroy removes it.

class FakeEl {
  className = "";
  textContent = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  disabled = false;
  isConnected = true;
  attrs = new Map<string, string>();
  children: FakeEl[] = [];
  constructor(readonly tag: string) {}
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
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
  replaceChildren(...c: FakeEl[]): void {
    this.children = [...c];
  }
  contains(o: unknown): boolean {
    return o === this || this.children.some((c) => c.contains(o));
  }
  closest(): null {
    return null;
  }
  remove(): void {}
  focus(): void {}
  addEventListener(): void {}
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const body = new FakeEl("body");
  vi.stubGlobal("document", {
    createElement: (t: string) => new FakeEl(t),
    activeElement: body,
    body,
  });
  vi.stubGlobal("HTMLButtonElement", FakeEl);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function rig(): Promise<{
  slot: FakeEl;
  view: ReturnType<typeof mountMinigameHost>;
  h: MinigameHandoff;
  game: ReturnType<typeof viewRig>;
  mod: ReturnType<typeof stubModule>;
  on(): boolean;
  push(): void;
  start(): Promise<void>;
  finish(): Promise<void>;
}> {
  const mod = stubModule();
  const states: HandoffState[] = [];
  const h = new MinigameHandoff({
    registry: stubRegistry({ fire: mod }),
    modeSource: stubMode("easy"),
    host: () => stubHost(),
    onChange: (s) => states.push(s),
    logError: () => {},
  });
  const game = viewRig({ onTrigger: h.onTrigger });
  const slot = new FakeEl("div");
  const view = mountMinigameHost(slot as unknown as HTMLElement, h, {
    focusGear: () => {},
    focusStory: () => {},
  });
  const push = (): void => {
    for (const s of states.splice(0)) view.update(s, false);
  };
  const last = (): ReturnType<typeof stubModule>["rounds"][number] => {
    const r = mod.rounds.at(-1);
    if (!r) throw new Error("no round");
    return r;
  };
  return {
    slot,
    view,
    h,
    game,
    mod,
    push,
    on: () => slot.hasAttribute("data-round"),
    async start() {
      game.flow.script.push(trigger(["Lead."]));
      game.vm.attach(game.flow);
      await flush();
      await game.go();
      push();
      last().ready();
      push();
    },
    async finish() {
      last().resolve({ band: "good" });
      await flush();
      push();
    },
  };
}

describe("#121 AC 1, 3: data-round on the stage while the host is visible", () => {
  it("off when idle and while the round is waiting, on when it plays", async () => {
    const r = await rig();
    r.view.update(r.h.state, false);
    expect(r.on()).toBe(false);
    r.game.flow.script.push(trigger(["Lead."]));
    r.game.vm.attach(r.game.flow);
    await flush();
    await r.game.go();
    r.push();
    expect(r.h.state.phase).toBe("waiting");
    expect(r.on()).toBe(false);
    r.mod.rounds[0]?.ready();
    r.push();
    expect(r.on()).toBe(true);
  });
  it("stays on with the result, so the host does not change size", async () => {
    const r = await rig();
    await r.start();
    await r.finish();
    expect(r.h.state.phase).toBe("result");
    expect(r.h.state.actions).toEqual(["retry", "continue"]);
    expect(r.on()).toBe(true);
  });
  it("off after Try again until the new round is ready", async () => {
    const r = await rig();
    await r.start();
    await r.finish();
    r.h.act("retry");
    await flush();
    r.push();
    expect(r.on()).toBe(false);
    r.mod.rounds.at(-1)?.ready();
    r.push();
    expect(r.on()).toBe(true);
  });
  it("off after Continue", async () => {
    const r = await rig();
    await r.start();
    await r.finish();
    r.game.flow.script.push(step(["After."]));
    r.h.act("continue");
    await flush();
    r.push();
    expect(r.h.state.phase).toBe("idle");
    expect(r.on()).toBe(false);
  });
  it("stays on when the band could not be saved (held)", async () => {
    const r = await rig();
    await r.start();
    await r.finish();
    r.game.flow.script.push(new Error("save failed"));
    r.h.act("continue");
    await flush();
    r.push();
    expect(r.h.state.phase).toBe("held");
    expect(r.on()).toBe(true);
  });
  it("off when the game is left during a round", async () => {
    const r = await rig();
    await r.start();
    expect(r.on()).toBe(true);
    r.game.vm.detach();
    r.push();
    expect(r.on()).toBe(false);
  });
  it("destroy removes it", async () => {
    const r = await rig();
    await r.start();
    expect(r.on()).toBe(true);
    r.view.destroy();
    expect(r.on()).toBe(false);
  });
});
