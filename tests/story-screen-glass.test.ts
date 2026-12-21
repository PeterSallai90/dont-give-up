import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isCastId, type CastId } from "../src/game/cast-tag";
import { PLACEMENTS } from "../src/game/figure-placement";
import { coverFit } from "../src/game/scene-fit";
import { mountStoryScreen } from "../src/ui/story-screen";

// #150 AC 1, 4, 10: story-screen.ts sets data-glass on the box. API:
//   mountStoryScreen(root, vm, focusGear?, figureFiles?: ReadonlySet<CastId>)
// A fake DOM as in story-screen-layout.test.ts; the box rectangle and the window are the test's.

const files = new Set<CastId>(
  readdirSync(resolve(__dirname, "../src/assets/characters"))
    .map((f) => f.replace(/\.svg$/u, ""))
    .filter(isCastId),
);

let boxRect = { x: 0, y: 0, w: 0, h: 0 };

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
  touched: string[] = [];
  constructor(readonly tag: string) {}
  setAttribute(k: string, v: string): void {
    this.touched.push(k);
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string): boolean {
    return this.attrs.has(k);
  }
  removeAttribute(k: string): void {
    this.touched.push(k);
    this.attrs.delete(k);
  }
  toggleAttribute(k: string, on: boolean): void {
    this.touched.push(k);
    if (on) this.attrs.set(k, "");
    else this.attrs.delete(k);
  }
  getBoundingClientRect(): object {
    const { x, y, w, h } = boxRect;
    return { x, y, width: w, height: h, left: x, top: y, right: x + w, bottom: y + h };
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
}

const VIEW = { w: 640, h: 360 };

/** A full-width box that covers the lowest `share` of standing Dani's face in the cabin. */
function covering(share: number, view = VIEW): typeof boxRect {
  const p = PLACEMENTS["cabin"]?.dani;
  if (!p) throw new Error("no Dani in the cabin");
  const f = coverFit(view.w, view.h);
  const top = f.y + (p.y + (580 - 800) * p.scale) * f.scale;
  const h = 62 * p.scale * f.scale;
  return { x: 0, y: top + h - share * h, w: view.w, h: 600 };
}
const COVER = (): typeof boxRect => covering(0.6);
const CLEAR = (): typeof boxRect => ({ x: 0, y: VIEW.h - 1, w: VIEW.w, h: 1 });

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(figureFiles: ReadonlySet<CastId> | null = files) {
  const observers: { cb: () => void; targets: FakeEl[] }[] = [];
  const frames: (() => void)[] = [];
  const resizers: (() => void)[] = [];
  const win = {
    innerWidth: VIEW.w,
    innerHeight: VIEW.h,
    addEventListener: (type: string, cb: () => void) =>
      void (type === "resize" && resizers.push(cb)),
    removeEventListener: () => {},
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", {
    createElement: (tag: string) => new FakeEl(tag),
    createRange: () => ({
      selectNodeContents: () => {},
      getClientRects: () => [{ width: 90, top: 0 }],
    }),
  });
  vi.stubGlobal("requestAnimationFrame", (cb: () => void) => frames.push(cb));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.stubGlobal(
    "ResizeObserver",
    class {
      o = { cb: () => {}, targets: [] as FakeEl[] };
      constructor(cb: () => void) {
        this.o.cb = cb;
        observers.push(this.o);
      }
      observe(t: FakeEl): void {
        this.o.targets.push(t);
      }
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  boxRect = COVER();
  const vm = { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() };
  const root = new FakeEl("div");
  const ui = mountStoryScreen(root as never, vm as never, undefined, figureFiles ?? undefined);
  const find = (cls: string): FakeEl => {
    const f = root.all().find((e) => e.has(cls));
    if (!f) throw new Error("no ." + cls);
    return f;
  };
  const box = find("story-screen__box");
  let seq = 0;
  const show = (screen: object, cast: CastId[] = ["dani"]): void =>
    ui.update({
      scene: "cabin",
      figures: { cast, look: "worn" },
      busy: false,
      seq: ++seq,
      focus: "continue",
      screen,
    } as never);
  /** One rendering frame: animation callbacks, then layout, then the resize observers. */
  const frame = (): void => {
    for (const cb of frames.splice(0)) cb();
    for (const o of observers) o.cb();
  };
  /** A resize event: new window and box rectangle, nothing decided yet. */
  const resize = (view: { w: number; h: number }, rect: typeof boxRect): void => {
    win.innerWidth = view.w;
    win.innerHeight = view.h;
    boxRect = rect;
    for (const cb of resizers) cb();
  };
  const glass = (): boolean => box.hasAttribute("data-glass");
  return { ui, box, find, show, frame, resize, glass, observers };
}

const LINE = { kind: "line", text: "Hello." };
const MENU = {
  kind: "choice",
  text: "Which?",
  options: [
    { index: 0, text: "A" },
    { index: 1, text: "B" },
  ],
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("#150 AC 1: data-glass is set before update returns", () => {
  it("a line and a menu over a covered face", () => {
    const r = rig();
    r.show(LINE);
    expect(r.glass()).toBe(true);
    r.show(MENU);
    expect(r.glass()).toBe(true);
  });
  it("and is removed again when no face is covered", () => {
    const r = rig();
    r.show(LINE);
    boxRect = CLEAR();
    r.show(MENU);
    expect(r.glass()).toBe(false);
  });
  it("19.9 % stays solid, 20.1 % goes see-through", () => {
    const r = rig();
    boxRect = covering(0.199);
    r.show(LINE);
    expect(r.glass()).toBe(false);
    boxRect = covering(0.201);
    r.show(LINE);
    expect(r.glass()).toBe(true);
  });
  it("uses the planned cast: no cast, or a figure with no file, stays solid", () => {
    const r = rig();
    r.show(LINE, []);
    expect(r.glass()).toBe(false);
    const other = rig(new Set<CastId>(["mira"]));
    other.show(LINE);
    expect(other.glass()).toBe(false);
  });
  it("uses the window size: upright and big windows stay solid", () => {
    const r = rig();
    for (const view of [
      { w: 360, h: 640 },
      { w: 1280, h: 720 },
    ]) {
      r.resize(view, { x: 0, y: 0, w: view.w, h: view.h });
      r.show(LINE);
      expect(r.glass(), view.w + "x" + view.h).toBe(false);
    }
  });
  it("without figureFiles the screen never touches data-glass", () => {
    const r = rig(null);
    r.show(LINE);
    r.show(MENU);
    r.frame();
    expect(r.box.touched).not.toContain("data-glass");
  });
});

describe("#150 AC 4: end line, blank, trigger, intro", () => {
  it("the end line and a blank screen are never see-through", () => {
    const r = rig();
    for (const screen of [{ kind: "end" }, { kind: "blank" }]) {
      r.show(LINE);
      expect(r.glass()).toBe(true);
      r.show(screen);
      expect(r.glass(), screen.kind).toBe(false);
    }
  });
  it("a trigger with a text keeps the box of the line, one without does not", () => {
    const r = rig();
    r.show({ kind: "trigger", id: "x", text: "Light the stove." });
    expect(r.glass()).toBe(true);
    r.show({ kind: "trigger", id: "x" });
    expect(r.glass()).toBe(false);
  });
  it("while the intro layout is up (picture 5) nothing is see-through", () => {
    const r = rig();
    r.ui.setOpening("shown");
    r.show(LINE);
    expect(r.glass()).toBe(false);
    r.ui.setOpening("off");
    expect(r.glass()).toBe(true);
  });
});

describe("#150 AC 10: resize, rotation, browser bars", () => {
  it("the observer callback decides at once, with no timer and no animation frame", () => {
    const r = rig();
    r.show(LINE);
    const timer = vi.spyOn(globalThis, "setTimeout");
    boxRect = CLEAR();
    r.observers[0]?.cb();
    expect(r.glass()).toBe(false);
    boxRect = COVER();
    r.observers[0]?.cb();
    expect(r.glass()).toBe(true);
    expect(timer).not.toHaveBeenCalled();
    timer.mockRestore();
  });
  it("the box itself is not observed (no observer loop)", () => {
    const r = rig();
    expect(r.observers.flatMap((o) => o.targets)).not.toContain(r.box);
  });
  it("the new state is there no later than 2 frames after the resize event", () => {
    vi.useFakeTimers();
    const r = rig();
    r.show(LINE);
    expect(r.glass()).toBe(true);
    r.resize(VIEW, CLEAR());
    r.frame();
    r.frame();
    expect(r.glass()).toBe(false);
    r.resize(VIEW, COVER());
    r.frame();
    r.frame();
    expect(r.glass()).toBe(true);
  });
  it("20 resizes around 19 % and 20 %: as many changes as threshold crossings", () => {
    vi.useFakeTimers();
    const shares = [
      0.19, 0.201, 0.199, 0.25, 0.3, 0.19, 0.1, 0.21, 0.22, 0.199, 0.201, 0.19, 0.5, 0.6, 0.201,
      0.199, 0.19, 0.201, 0.21, 0.19,
    ];
    expect(shares).toHaveLength(20);
    const want = shares.map((s) => s >= 0.2);
    const crossings = want.filter((w, i) => w !== (want[i - 1] ?? false)).length;
    const r = rig();
    boxRect = CLEAR();
    r.show(LINE);
    let last = r.glass();
    let changes = 0;
    shares.forEach((share, i) => {
      r.resize(VIEW, covering(share));
      for (let n = 0; n < 2; n++) {
        r.frame();
        if (r.glass() !== last) changes++;
        last = r.glass();
      }
      expect(last, "step " + i + " at " + share).toBe(want[i]);
    });
    expect(changes).toBe(crossings);
  });
});
