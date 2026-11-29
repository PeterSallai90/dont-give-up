import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MinigameHandoff, type HandoffState } from "../src/game/minigame-handoff";
import { mountMinigameHost } from "../src/ui/minigame-host";
import { stubHost, stubMode, stubModule, stubRegistry } from "./helpers/minigame-stubs";
import { flush, trigger, viewRig } from "./helpers/story-view-rig";

class FakeEl {
  className = "";
  textContent = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  disabled = false;
  connected = true;
  children: FakeEl[] = [];
  parent: FakeEl | undefined;
  handlers = new Map<string, ((e: unknown) => void)[]>();
  constructor(readonly tag: string) {}
  get isConnected(): boolean {
    return this.connected;
  }
  setAttribute(): void {}
  append(...c: FakeEl[]): void {
    for (const x of c) {
      x.parent = this;
      this.children.push(x);
    }
  }
  replaceChildren(...c: FakeEl[]): void {
    this.children = [];
    this.append(...c);
  }
  contains(o: unknown): boolean {
    return o === this || this.children.some((c) => c.contains(o));
  }
  closest(): null {
    return null;
  }
  remove(): void {
    this.connected = false;
  }
  focus(): void {
    // Like a browser: a detached, hidden or disabled element cannot take focus.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    if (this.connected && !this.disabled && !this.hidden) active = this;
  }
  addEventListener(t: string, f: (e: unknown) => void): void {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), f]);
  }
}
let active: FakeEl | undefined;
const body = new FakeEl("body");

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  active = body;
  vi.stubGlobal("document", {
    createElement: (t: string) => new FakeEl(t),
    get activeElement() {
      return active;
    },
    body,
  });
  vi.stubGlobal("HTMLButtonElement", FakeEl);
});
afterEach(() => vi.unstubAllGlobals());

describe("#68: focus stays on the host group when a band shows", () => {
  it("moves to the host although the module removed the focused button", async () => {
    const mod = stubModule();
    const states: HandoffState[] = [];
    const h = new MinigameHandoff({
      registry: stubRegistry({ fire: mod }),
      modeSource: stubMode("normal"),
      host: () => stubHost(),
      onChange: (s) => states.push(s),
      logError: () => {},
    });
    const r = viewRig({ onTrigger: h.onTrigger });
    r.flow.script.push(trigger(["Lead."]));
    r.vm.attach(r.flow);
    await flush();
    await r.go();
    const slot = new FakeEl("div");
    const view = mountMinigameHost(slot as unknown as HTMLElement, h, {
      focusGear: () => {},
      focusStory: () => {},
    });
    const push = (): void => {
      for (const s of states.splice(0)) view.update(s, false);
    };
    push();
    const round = mod.rounds[mod.rounds.length - 1];
    round?.ready();
    push();
    const host = view.element as unknown as FakeEl;
    // The player presses a module button; it focuses, then the module removes it and resolves.
    const btn = new FakeEl("button");
    host.append(btn);
    btn.focus();
    expect(active).toBe(btn);
    btn.remove();
    active = body;
    round?.resolve({ band: "good" });
    await flush();
    push();
    expect(active).toBe(host);
  });
});
