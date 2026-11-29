import { afterEach, describe, expect, it, vi } from "vitest";
import { mountSettings } from "../src/ui/settings-panel";

class FakeEl {
  className = "";
  textContent = "";
  innerHTML = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  open = false;
  handlers = new Map<string, ((e: unknown) => void)[]>();
  constructor(readonly tag: string) {}
  setAttribute(): void {}
  append(): void {}
  replaceChildren(): void {}
  remove(): void {}
  focus(): void {}
  showModal(): void {
    this.open = true;
  }
  close(): void {
    this.open = false;
  }
  querySelector(): null {
    return null;
  }
  addEventListener(t: string, f: (e: unknown) => void): void {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), f]);
  }
}

describe("settings gear: held Enter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("cancels key repeats so a held key never opens the panel", () => {
    const made: FakeEl[] = [];
    vi.stubGlobal("document", {
      createElement: (t: string) => {
        const e = new FakeEl(t);
        made.push(e);
        return e;
      },
    });
    const menu = { available: true, view: "closed", open: vi.fn() };
    mountSettings(new FakeEl("div") as unknown as HTMLElement, menu as never);
    const gear = made.find((e) => e.tag === "button") as FakeEl;
    const press = (repeat: boolean): boolean => {
      const e = {
        repeat,
        defaultPrevented: false,
        preventDefault: () => (e.defaultPrevented = true),
      };
      for (const f of gear.handlers.get("keydown") ?? []) f(e);
      return e.defaultPrevented;
    };
    expect(press(true)).toBe(true);
    expect(press(false)).toBe(false);
  });
});
