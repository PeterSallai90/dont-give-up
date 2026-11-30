import { afterEach, describe, expect, it, vi } from "vitest";
import { mountStoryScreen } from "../src/ui/story-screen";

class FakeEl {
  className = "";
  textContent = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  disabled = false;
  dataset: Record<string, string> = {};
  children: FakeEl[] = [];
  parent: FakeEl | undefined;
  attrs = new Map<string, string>();
  handlers = new Map<string, ((e: unknown) => void)[]>();
  constructor(readonly tag: string) {}
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  toggleAttribute(k: string, on: boolean): void {
    if (on) this.attrs.set(k, "");
    else this.attrs.delete(k);
  }
  append(...c: FakeEl[]): void {
    for (const x of c) {
      x.parent = this;
      this.children.push(x);
    }
  }
  prepend(...c: FakeEl[]): void {
    this.append(...c);
  }
  replaceChildren(...c: FakeEl[]): void {
    this.children = [];
    this.append(...c);
  }
  remove(): void {}
  focus(): void {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    focused = this;
  }
  addEventListener(t: string, f: (e: unknown) => void): void {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), f]);
  }
  key(init: { key: string; repeat: boolean }): { defaultPrevented: boolean } {
    const e = {
      ...init,
      defaultPrevented: false,
      preventDefault(): void {
        this.defaultPrevented = true;
      },
    };
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    for (let n: FakeEl | undefined = this; n; n = n.parent)
      for (const f of n.handlers.get("keydown") ?? []) f(e);
    return e;
  }
}
let focused: FakeEl | undefined;

describe("story screen: held Enter", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("never presses an option while Enter is held across the line-to-choice change", () => {
    vi.stubGlobal("document", { createElement: (t: string) => new FakeEl(t) });
    const pick = vi.fn();
    const root = new FakeEl("div");
    const ui = mountStoryScreen(root as unknown as HTMLElement, {
      continue: vi.fn(),
      pick,
      closeCard: vi.fn(),
    });
    const base = { scene: undefined, busy: false };
    ui.update({
      ...base,
      seq: 1,
      focus: "continue",
      screen: { kind: "line", text: "Hi" },
    } as never);
    expect(focused?.tag).toBe("button");
    expect(focused?.key({ key: "Enter", repeat: true }).defaultPrevented).toBe(true);
    ui.update({
      ...base,
      seq: 2,
      focus: "first-option",
      screen: {
        kind: "choice",
        text: "Hi",
        options: [
          { index: 0, text: "A" },
          { index: 1, text: "B" },
        ],
      },
    } as never);
    const first = focused as FakeEl;
    expect(first.className).toContain("story-choice");
    // A native click comes only from a non-repeat Enter; repeats must be cancelled.
    for (let i = 0; i < 5; i++)
      expect(first.key({ key: "Enter", repeat: true }).defaultPrevented).toBe(true);
    expect(first.key({ key: "Enter", repeat: false }).defaultPrevented).toBe(false);
    expect(pick).not.toHaveBeenCalled();
  });

  it("keeps the live region in the DOM before the first line", () => {
    vi.stubGlobal("document", { createElement: (t: string) => new FakeEl(t) });
    const root = new FakeEl("div");
    const ui = mountStoryScreen(root as unknown as HTMLElement, {
      continue: vi.fn(),
      pick: vi.fn(),
      closeCard: vi.fn(),
    });
    ui.update({
      scene: undefined,
      busy: false,
      seq: 0,
      focus: "line",
      screen: { kind: "blank" },
    } as never);
    // The scene label is the first child since #18; the box follows it.
    const box = root.children[0]?.children.find((c) =>
      c.className.includes("story-screen__box"),
    ) as FakeEl;
    expect(box.hidden).toBe(false);
    expect(box.attrs.has("data-blank")).toBe(true);
  });

  it("focuses Continue on the first line after a busy blank state (#63)", () => {
    vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
    const original = FakeEl.prototype.focus;
    // Like a browser: a disabled button cannot take focus.
    FakeEl.prototype.focus = function (this: FakeEl): void {
      if (!this.disabled) original.call(this);
    };
    try {
      focused = undefined;
      const root = new FakeEl("div");
      const ui = mountStoryScreen(root as unknown as HTMLElement, {
        continue: vi.fn(),
        pick: vi.fn(),
        closeCard: vi.fn(),
      });
      const base = { scene: undefined, busy: false, focus: "lines" };
      ui.update({ ...base, busy: true, seq: 1, screen: { kind: "blank" } } as never);
      ui.update({
        ...base,
        seq: 2,
        focus: "continue",
        screen: { kind: "line", text: "Hi" },
      } as never);
      expect((focused as FakeEl | undefined)?.className).toContain("story-screen__continue");
    } finally {
      FakeEl.prototype.focus = original;
    }
  });
});
