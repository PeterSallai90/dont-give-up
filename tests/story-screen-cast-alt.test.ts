import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import { mountStoryScreen } from "../src/ui/story-screen";

// #108 AC 8 and 10: the cast sentence is part of the one label of the picture. The label is the
// place, a space and the sentence, in the same node (role img, no aria-live, no second label); it
// changes silently; picture 5 keeps its own alt text while it is shown.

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

interface Ui extends ReturnType<typeof mountStoryScreen> {
  setSceneAlt(text: string): void;
  setCastAlt(text: string | undefined): void;
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig() {
  vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
  const vm = { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() };
  const root = new FakeEl("div");
  const ui = mountStoryScreen(root as unknown as HTMLElement, vm as never) as Ui;
  const all = root.all();
  const scene = all.find((e) => e.has("story-screen__scene")) as FakeEl;
  const line = all.find((e) => e.has("story-screen__line")) as FakeEl;
  return { ui, scene, line, root, label: (): string | undefined => scene.attrs.get("aria-label") };
}

const PLACE = "Inside an old hunting lodge.";
const CAST = "Mira, Lili and Dani stand close together.";

afterEach(() => vi.unstubAllGlobals());

describe("AC 8: one label, the place first and the cast sentence after it", () => {
  it("is the place, a space and the sentence", () => {
    const r = rig();
    r.ui.setSceneAlt(PLACE);
    r.ui.setCastAlt(CAST);
    expect(r.label()).toBe(PLACE + " " + CAST);
  });

  it("works in the other order too, and a new place keeps the sentence", () => {
    const r = rig();
    r.ui.setCastAlt(CAST);
    r.ui.setSceneAlt(PLACE);
    expect(r.label()).toBe(PLACE + " " + CAST);
    r.ui.setSceneAlt("On a footpath.");
    expect(r.label()).toBe("On a footpath. " + CAST);
  });

  it("no sentence (undefined) is the place alone, and the sentence can change", () => {
    const r = rig();
    r.ui.setSceneAlt(PLACE);
    r.ui.setCastAlt(CAST);
    r.ui.setCastAlt(undefined);
    expect(r.label()).toBe(PLACE);
    r.ui.setCastAlt("Two.");
    r.ui.setCastAlt("Three.");
    expect(r.label()).toBe(PLACE + " Three.");
  });

  it("stays the one non-live image node: role img, no aria-live, no child, not hidden", () => {
    const r = rig();
    r.ui.setSceneAlt(PLACE);
    r.ui.setCastAlt(CAST);
    r.ui.setCastAlt("Another.");
    expect(r.scene.attrs.get("role")).toBe("img");
    expect(r.scene.attrs.has("aria-live")).toBe(false);
    expect(r.scene.attrs.has("aria-hidden")).toBe(false);
    expect(r.scene.children).toEqual([]);
    expect(r.scene.textContent).toBe("");
  });

  it("changing the sentence does not touch the live line", () => {
    const r = rig();
    r.ui.update({
      scene: "cabin",
      busy: false,
      seq: 1,
      focus: "continue",
      screen: { kind: "line", text: "Hello." },
    } as never);
    r.ui.setSceneAlt(PLACE);
    r.ui.setCastAlt(CAST);
    expect(r.line.textContent).toBe("Hello.");
    expect(r.line.attrs.get("aria-live")).toBe("polite");
    for (let n: FakeEl | undefined = r.line; n; n = n.parent) {
      expect(n.has("story-screen__scene")).toBe(false);
    }
  });

  it("a state update keeps the sentence", () => {
    const r = rig();
    r.ui.setSceneAlt(PLACE);
    r.ui.setCastAlt(CAST);
    r.ui.update({
      scene: "cabin",
      busy: false,
      seq: 1,
      focus: "continue",
      screen: { kind: "line", text: "Hello." },
    } as never);
    expect(r.label()).toBe(PLACE + " " + CAST);
  });
});

describe("AC 8: picture 5 keeps its own alt text until it leaves", () => {
  it("while it is shown only its text is read, afterwards the place and the sentence", () => {
    const r = rig();
    r.ui.setSceneAlt(PLACE);
    r.ui.setCastAlt(CAST);
    r.ui.setOpening("shown");
    expect(r.label()).toBe(t("intro.beat.5.alt"));
    r.ui.setCastAlt("Changed while it is shown.");
    expect(r.label()).toBe(t("intro.beat.5.alt"));
    r.ui.setOpening("off");
    expect(r.label()).toBe(PLACE + " Changed while it is shown.");
  });

  it("at P0-1 without a picture the place is read, with the sentence if there is one", () => {
    const r = rig();
    r.ui.setSceneAlt(PLACE);
    r.ui.setOpening("open");
    expect(r.label()).toBe(PLACE);
  });
});
