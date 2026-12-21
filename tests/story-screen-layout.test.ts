import { afterEach, describe, expect, it, vi } from "vitest";
import { mountStoryScreen } from "../src/ui/story-screen";

// #139 AC 4, 5, 8, 10: what story-screen.ts decides in code. A fake DOM (like
// story-screen-scene.test.ts) with querySelectorAll, a fake ResizeObserver and a fake range whose
// line counts the test sets. Nothing here needs a browser.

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
  has(cls: string): boolean {
    return this.className.split(/\s+/u).includes(cls);
  }
  /** An attribute set by setAttribute, toggleAttribute or dataset (either way is fine). */
  flag(name: string): boolean {
    return this.attrs.has("data-" + name) || name in this.dataset;
  }
}

const observers: { cb: () => void; targets: FakeEl[]; disconnect: ReturnType<typeof vi.fn> }[] = [];
let lines = 1;

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(withObserver = true) {
  observers.length = 0;
  lines = 1;
  let cur: FakeEl | undefined;
  vi.stubGlobal("document", {
    createElement: (tag: string) => new FakeEl(tag),
    createRange: () => ({
      selectNodeContents: (b: FakeEl) => void (cur = b),
      getClientRects: () =>
        cur === undefined
          ? []
          : Array.from({ length: lines }, (_, k) => ({ width: 90, top: k * 20 })),
    }),
  });
  if (withObserver)
    vi.stubGlobal(
      "ResizeObserver",
      class {
        o = { cb: () => {}, targets: [] as FakeEl[], disconnect: vi.fn() };
        constructor(cb: () => void) {
          this.o.cb = cb;
          observers.push(this.o);
        }
        observe(t: FakeEl): void {
          this.o.targets.push(t);
        }
        unobserve(): void {}
        disconnect(): void {
          this.o.disconnect();
        }
      },
    );
  const vm = { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() };
  const root = new FakeEl("div");
  const ui = mountStoryScreen(root as never, vm as never);
  const find = (cls: string): FakeEl => {
    const f = root.all().find((e) => e.has(cls));
    if (!f) throw new Error("no ." + cls);
    return f;
  };
  let seq = 0;
  const show = (screen: object, extra: object = {}): void =>
    ui.update({
      scene: "cabin",
      busy: false,
      seq: ++seq,
      focus: "continue",
      screen,
      ...extra,
    } as never);
  const menu = (n: number): object => ({
    kind: "choice",
    text: "Which?",
    options: Array.from({ length: n }, (_, i) => ({ index: i, text: "Option " + i })),
  });
  return { ui, find, show, menu, root };
}

afterEach(() => vi.unstubAllGlobals());

describe("#139 AC 4: the stack decision is made before update returns", () => {
  it("a menu of 3 one-line labels has data-cols 3 as soon as update has returned", () => {
    const r = rig();
    r.show(r.menu(3));
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBe("3");
  });
  it("a menu of 5 gets 3 columns, a menu of 4 two", () => {
    const r = rig();
    r.show(r.menu(5));
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBe("3");
    r.show(r.menu(4));
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBe("2");
  });
  it("a label of three lines in its column leaves the menu stacked (no attribute)", () => {
    const r = rig();
    lines = 3;
    r.show(r.menu(3));
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBeNull();
  });
  it("a screen without a menu has no columns and the group stays hidden", () => {
    const r = rig();
    r.show(r.menu(3));
    r.show({ kind: "line", text: "Hello." });
    expect(r.find("story-screen__choices").hidden).toBe(true);
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBeNull();
  });
  it("a new menu in the same group decides again (the labels changed)", () => {
    const r = rig();
    lines = 3;
    r.show(r.menu(2));
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBeNull();
    lines = 1;
    r.show(r.menu(2));
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBe("2");
  });
});

describe("#139 AC 8: resize, rotation, zoom and font load decide in the same frame", () => {
  it("one observer watches the section and the line", () => {
    const r = rig();
    expect(observers.length).toBe(1);
    const watched = observers[0]?.targets ?? [];
    expect(watched).toContain(r.find("story-screen"));
    expect(watched).toContain(r.find("story-screen__line"));
  });
  it("the observer callback decides at once, with no timer and no animation frame", () => {
    const r = rig();
    const timer = vi.spyOn(globalThis, "setTimeout");
    const frame = vi.fn();
    vi.stubGlobal("requestAnimationFrame", frame);
    lines = 3;
    r.show(r.menu(3));
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBeNull();
    lines = 1;
    observers[0]?.cb();
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBe("3");
    lines = 3;
    observers[0]?.cb();
    expect(r.find("story-screen__choices").getAttribute("data-cols")).toBeNull();
    expect(timer).not.toHaveBeenCalled();
    expect(frame).not.toHaveBeenCalled();
    timer.mockRestore();
  });
  it("destroy disconnects the observer", () => {
    const r = rig();
    r.ui.destroy();
    expect(observers[0]?.disconnect).toHaveBeenCalled();
  });
  it("without ResizeObserver (a test DOM) mounting and updating still work", () => {
    const r = rig(false);
    expect(() => r.show(r.menu(3))).not.toThrow();
    expect(() => r.ui.destroy()).not.toThrow();
  });
});

describe("#139 AC 5: end line and Continue state", () => {
  it("the end line marks the box (data-end), a line or a menu does not", () => {
    const r = rig();
    const box = r.find("story-screen__box");
    r.show({ kind: "end" });
    expect(box.flag("end")).toBe(true);
    r.show({ kind: "line", text: "Hello." });
    expect(box.flag("end")).toBe(false);
    r.show(r.menu(2));
    expect(box.flag("end")).toBe(false);
  });
  it("the end line has no Continue button shown", () => {
    const r = rig();
    r.show({ kind: "end" });
    expect(r.find("story-screen__continue").hidden).toBe(true);
  });
  it("a busy line keeps Continue shown and only disables it (the box rectangle stays)", () => {
    const r = rig();
    const c = r.find("story-screen__continue");
    r.show({ kind: "line", text: "Hello." });
    expect(c.hidden).toBe(false);
    r.show({ kind: "line", text: "Hello." }, { busy: true });
    expect(c.hidden).toBe(false);
    expect(c.disabled).toBe(true);
  });
  it("a trigger with a text marks the box (data-wait) so its Continue column stays", () => {
    const r = rig();
    const box = r.find("story-screen__box");
    r.show({ kind: "trigger", id: "x", text: "Light the stove." });
    expect(box.flag("wait")).toBe(true);
    expect(r.find("story-screen__continue").hidden).toBe(true);
  });
  it("a trigger without a text, a line and a menu do not have data-wait", () => {
    const r = rig();
    const box = r.find("story-screen__box");
    r.show({ kind: "trigger", id: "x" });
    expect(box.flag("wait")).toBe(false);
    r.show({ kind: "line", text: "Hello." });
    expect(box.flag("wait")).toBe(false);
    r.show(r.menu(2));
    expect(box.flag("wait")).toBe(false);
  });
});

describe("#139 AC 10: reading order and roles are unchanged", () => {
  it("the box holds the line, Continue and the choices in that DOM order", () => {
    const r = rig();
    const box = r.find("story-screen__box");
    expect(box.children.map((c) => c.className.split(" ").at(-1))).toEqual([
      "story-screen__line",
      "story-screen__continue",
      "story-screen__choices",
    ]);
  });
  it("the line is aria-live polite; the choices are a group with a label", () => {
    const r = rig();
    expect(r.find("story-screen__line").getAttribute("aria-live")).toBe("polite");
    const g = r.find("story-screen__choices");
    expect(g.getAttribute("role")).toBe("group");
    expect(g.getAttribute("aria-label")).toBeTruthy();
  });
  it("the options stay in story order in the group", () => {
    const r = rig();
    r.show(r.menu(5));
    const texts = r.find("story-screen__choices").children.map((b) => b.textContent);
    expect(texts).toEqual(["Option 0", "Option 1", "Option 2", "Option 3", "Option 4"]);
  });
});
