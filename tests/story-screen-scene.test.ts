import { afterEach, describe, expect, it, vi } from "vitest";
import { mountStoryScreen } from "../src/ui/story-screen";

// #18 AC 14: the picture label in the DOM (fake DOM, like tutorial-card-view.test.ts).
// Fails until the story screen has .story-screen__scene and setSceneAlt.

class FakeEl {
  className = "";
  textContent = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  disabled = false;
  inert = false;
  dataset: Record<string, string> = {};
  children: FakeEl[] = [];
  parent: FakeEl | undefined;
  attrs = new Map<string, string>();
  handlers = new Map<string, ((e: unknown) => void)[]>();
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
  focus(): void {}
  addEventListener(t: string, f: (e: unknown) => void): void {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), f]);
  }
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
  has(cls: string): boolean {
    return this.className.split(/\s+/u).includes(cls);
  }
}

type Ui = ReturnType<typeof mountStoryScreen> & { setSceneAlt(text: string): void };

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig() {
  vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
  const vm = { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() };
  const root = new FakeEl("div");
  const ui = mountStoryScreen(root as unknown as HTMLElement, vm as never) as Ui;
  const all = root.all();
  const pick = (cls: string): FakeEl => {
    const f = all.find((e) => e.has(cls));
    if (!f) throw new Error(`no .${cls}`);
    return f;
  };
  const show = (scene: string | undefined, seq = 1): void =>
    ui.update({
      scene,
      busy: false,
      seq,
      focus: "continue",
      screen: { kind: "line", text: "Hello." },
    } as never);
  return { ui, pick, show, root };
}

afterEach(() => vi.unstubAllGlobals());

describe("AC 14: the picture is a non-live image with a label", () => {
  it("has role img, an aria-label and no aria-live", () => {
    const r = rig();
    r.ui.setSceneAlt("Inside an old hunting lodge.");
    const s = r.pick("story-screen__scene");
    expect(s.attrs.get("role")).toBe("img");
    expect(s.attrs.get("aria-label")).toBe("Inside an old hunting lodge.");
    expect(s.attrs.has("aria-live")).toBe(false);
  });
  it("setSceneAlt updates the label", () => {
    const r = rig();
    r.ui.setSceneAlt("One.");
    r.ui.setSceneAlt("Two.");
    expect(r.pick("story-screen__scene").attrs.get("aria-label")).toBe("Two.");
  });
  it("is the first child of the story screen and does not contain the line", () => {
    const r = rig();
    const s = r.pick("story-screen__scene");
    const screen = r.pick("story-screen");
    expect(screen.children[0]).toBe(s);
    expect(s.all().some((e) => e.has("story-screen__line"))).toBe(false);
  });
  it("the line keeps its own aria-live and is not inside the picture", () => {
    const r = rig();
    const line = r.pick("story-screen__line");
    expect(line.attrs.get("aria-live")).toBe("polite");
    for (let n: FakeEl | undefined = line; n; n = n.parent) {
      expect(n.has("story-screen__scene")).toBe(false);
    }
  });
  it("a state update does not change the label or add aria-live to the picture", () => {
    const r = rig();
    r.ui.setSceneAlt("Keep.");
    r.show("cabin");
    const s = r.pick("story-screen__scene");
    expect(s.attrs.get("aria-label")).toBe("Keep.");
    expect(s.attrs.has("aria-live")).toBe(false);
  });
  it("data-scene on the screen carries the display scene", () => {
    const r = rig();
    r.show("wood_path");
    expect(r.pick("story-screen").dataset["scene"]).toBe("wood_path");
    r.show("manor_gate", 2);
    expect(r.pick("story-screen").dataset["scene"]).toBe("manor_gate");
  });
});
