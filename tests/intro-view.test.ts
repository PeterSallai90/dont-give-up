/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-this-alias */
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../src/i18n/en.json";
import { mountStoryScreen } from "../src/ui/story-screen";
import type { IntroState } from "./helpers/intro-api";

// Issue #19 AC 4 (Escape), AC 5 (hand-over), AC 7, AC 10 and the gear rule: the intro view in a fake DOM
// (as in tests/story-screen-keys.test.ts). ASSUMPTION (the plan names only beginIntro(actions)):
// screen.beginIntro({ advance(repeat), togglePause(), skip() }) returns { update(state: IntroState) },
// the Pause button shows only when state.canPause. Class names are the ones fixed in the plan.
// Expected to fail until src/ui/story-screen.ts has beginIntro.

const text = en as unknown as Record<string, string>;

class FakeEl {
  className = "";
  tabIndex = 0;
  type = "";
  hidden = false;
  disabled = false;
  inert = false;
  dataset: Record<string, string> = {};
  children: FakeEl[] = [];
  parent: FakeEl | undefined;
  attrs = new Map<string, string>();
  handlers = new Map<string, ((e: any) => void)[]>();
  writes = 0;
  private text = "";
  constructor(readonly tag: string) {}
  get tagName(): string {
    return this.tag.toUpperCase();
  }
  get textContent(): string {
    return this.text;
  }
  set textContent(v: string) {
    this.text = v;
    this.writes++;
  }
  get classList(): any {
    const self = this;
    return {
      add: (c: string) => (self.className = (self.className + " " + c).trim()),
      remove: (c: string) =>
        (self.className = self.className
          .split(/\s+/u)
          .filter((x) => x !== c)
          .join(" ")),
      contains: (c: string) => self.className.split(/\s+/u).includes(c),
      toggle: (c: string, on?: boolean) => {
        const has = self.className.split(/\s+/u).includes(c);
        if (on ?? !has) {
          if (!has) self.className = (self.className + " " + c).trim();
        } else
          self.className = self.className
            .split(/\s+/u)
            .filter((x) => x !== c)
            .join(" ");
      },
    };
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  getAttribute(k: string): string | null {
    return this.attrs.get(k) ?? null;
  }
  hasAttribute(k: string): boolean {
    return this.attrs.has(k);
  }
  removeAttribute(k: string): void {
    this.attrs.delete(k);
  }
  toggleAttribute(k: string, on?: boolean): void {
    if (on ?? !this.attrs.has(k)) this.attrs.set(k, "");
    else this.attrs.delete(k);
  }
  append(...c: FakeEl[]): void {
    for (const x of c) {
      x.remove();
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
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this);
    this.parent = undefined;
  }
  focus(): void {
    focused = this;
  }
  addEventListener(t: string, f: (e: any) => void): void {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), f]);
  }
  removeEventListener(t: string, f: (e: any) => void): void {
    this.handlers.set(
      t,
      (this.handlers.get(t) ?? []).filter((x) => x !== f),
    );
  }
  /** Dispatches a bubbling event from this node; returns whether it was cancelled. */
  fire(type: string, init: Record<string, unknown> = {}): { defaultPrevented: boolean } {
    const e = {
      ...init,
      type,
      target: this,
      defaultPrevented: false,
      preventDefault(): void {
        this.defaultPrevented = true;
      },
      stopPropagation(): void {
        (this as any).stopped = true;
      },
    } as any;
    for (let n: FakeEl | undefined = this; n && !e.stopped; n = n.parent)
      for (const f of n.handlers.get(type) ?? []) f(e);
    return e;
  }
}
let focused: FakeEl | undefined;

const all = (n: FakeEl): FakeEl[] => [n, ...n.children.flatMap(all)];
const byClass = (n: FakeEl, c: string): FakeEl[] =>
  all(n).filter((x) => x.className.split(/\s+/u).includes(c));
const one = (n: FakeEl, c: string): FakeEl => {
  const f = byClass(n, c)[0];
  if (!f) throw new Error("no element with class " + c);
  return f;
};

function setup(): {
  root: FakeEl;
  gear: FakeEl;
  ui: ReturnType<typeof mountStoryScreen> & {
    beginIntro: (a: unknown) => { update(s: IntroState): void };
  };
  actions: {
    advance: ReturnType<typeof vi.fn>;
    togglePause: ReturnType<typeof vi.fn>;
    skip: ReturnType<typeof vi.fn>;
  };
  screen: FakeEl;
} {
  vi.stubGlobal("document", { createElement: (t: string) => new FakeEl(t) });
  focused = undefined;
  const root = new FakeEl("div");
  const gear = new FakeEl("button");
  gear.className = "settings-gear";
  root.append(gear);
  const ui = mountStoryScreen(
    root as unknown as HTMLElement,
    { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() },
    () => gear.focus(),
  ) as any;
  const actions = { advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() };
  const screen = one(root, "story-screen");
  return { root, gear, ui, actions, screen };
}
const st = (o: Partial<IntroState> = {}): IntroState => ({
  beat: 1,
  phase: "beat",
  line: "L1",
  lineVisible: true,
  paused: false,
  canPause: true,
  stillShown: false,
  ...o,
});
const lineState = (txt: string): any => ({
  screen: { kind: "line", text: txt },
  busy: false,
  scene: "cart_camp",
  focus: "continue",
  seq: 1,
});
const blank: any = {
  screen: { kind: "blank" },
  busy: true,
  scene: undefined,
  focus: "lines",
  seq: 0,
};

describe("AC 10: structure, names, order and focus", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("the region has the intro label; the controls are real buttons in the order Pause, Next, Skip", () => {
    const { ui, actions, screen } = setup();
    const intro = ui.beginIntro(actions);
    intro.update(st());
    expect(screen.attrs.has("data-intro") || "intro" in screen.dataset).toBe(true);
    expect(screen.attrs.get("aria-label")).toBe(text["intro.region.label"]);
    const controls = one(screen, "intro-controls");
    expect(controls.children.map((b) => b.tag)).toEqual(["button", "button", "button"]);
    expect(controls.children.map((b) => b.className)).toEqual([
      expect.stringContaining("intro-controls__pause"),
      expect.stringContaining("intro-controls__next"),
      expect.stringContaining("intro-controls__skip"),
    ]);
    expect(controls.children.map((b) => b.textContent)).toEqual([
      text["intro.pause"],
      text["intro.next"],
      text["intro.skip"],
    ]);
  });

  it("focus starts on Pause; Pause becomes Resume in the same button and keeps focus", () => {
    const { ui, actions, screen } = setup();
    const intro = ui.beginIntro(actions);
    intro.update(st());
    const pause = one(screen, "intro-controls__pause");
    expect(focused).toBe(pause);
    intro.update(st({ paused: true }));
    expect(one(screen, "intro-controls__pause")).toBe(pause);
    expect(pause.textContent).toBe(text["intro.resume"]);
    expect(focused).toBe(pause);
    intro.update(st({ paused: false }));
    expect(pause.textContent).toBe(text["intro.pause"]);
  });

  it("reduced motion: no Pause button and focus starts on Next", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st({ canPause: false }));
    const pause = byClass(screen, "intro-controls__pause")[0];
    expect(pause === undefined || pause.hidden || pause.parent === undefined).toBe(true);
    expect(focused).toBe(one(screen, "intro-controls__next"));
  });

  it("the backdrop label is hidden from the accessibility tree while the intro plays", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st());
    expect(one(screen, "story-screen__scene").attrs.get("aria-hidden")).toBe("true");
  });

  it("each still is an image with its own alt text, hidden while no still is on show", () => {
    const { ui, actions, screen } = setup();
    const intro = ui.beginIntro(actions);
    intro.update(st());
    const still = one(screen, "intro-still");
    expect(still.attrs.get("role")).toBe("img");
    expect(still.hidden).toBe(true);
    intro.update(st({ beat: 3, stillShown: true }));
    expect(still.hidden).toBe(false);
    expect(still.attrs.get("aria-label")).toBe(text["intro.beat.3.alt"]);
    intro.update(st({ beat: 4, stillShown: true }));
    expect(still.attrs.get("aria-label")).toBe(text["intro.beat.4.alt"]);
  });

  it("the line is the polite live region and carries the beat text", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st({ line: "Hello" }));
    const line = one(screen, "story-screen__line");
    expect(line.attrs.get("aria-live")).toBe("polite");
    expect(line.textContent).toBe("Hello");
  });
});

describe("AC 2, 4 and 10: keys and clicks", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("Escape skips once and never on repeat", () => {
    const { ui, actions, root, screen } = setup();
    ui.beginIntro(actions).update(st());
    one(screen, "story-screen__line").fire("keydown", { key: "Escape", repeat: false });
    expect(actions.skip).toHaveBeenCalledTimes(1);
    one(root, "story-screen__line").fire("keydown", { key: "Escape", repeat: true });
    expect(actions.skip).toHaveBeenCalledTimes(1);
  });

  it("Enter and Space advance when the target is not a button, and never when it is one", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st());
    const line = one(screen, "story-screen__line");
    line.fire("keydown", { key: "Enter", repeat: false });
    line.fire("keydown", { key: " ", repeat: false });
    expect(actions.advance).toHaveBeenCalledTimes(2);
    for (const c of ["intro-controls__pause", "intro-controls__next", "intro-controls__skip"]) {
      one(screen, c).fire("keydown", { key: "Enter", repeat: false });
      one(screen, c).fire("keydown", { key: " ", repeat: false });
    }
    expect(actions.advance).toHaveBeenCalledTimes(2);
  });

  it("a held Enter off a button only ever reports a repeat", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st());
    const line = one(screen, "story-screen__line");
    for (let i = 0; i < 4; i++) line.fire("keydown", { key: "Enter", repeat: true });
    for (const c of actions.advance.mock.calls) expect(c[0]).toBe(true);
  });

  it("clicks: the picture and Next advance, Skip skips, Pause toggles", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st());
    one(screen, "intro-tap").fire("click", {});
    one(screen, "intro-controls__next").fire("click", {});
    expect(actions.advance).toHaveBeenCalledTimes(2);
    one(screen, "intro-controls__skip").fire("click", {});
    expect(actions.skip).toHaveBeenCalledTimes(1);
    one(screen, "intro-controls__pause").fire("click", {});
    expect(actions.togglePause).toHaveBeenCalledTimes(1);
  });

  it("the key listener is not on window or document (ADR 0004)", () => {
    const add = vi.fn();
    vi.stubGlobal("window", { addEventListener: add });
    const { ui, actions } = setup();
    vi.stubGlobal("document", {
      createElement: (t: string) => new FakeEl(t),
      addEventListener: add,
    });
    ui.beginIntro(actions).update(st());
    expect(add.mock.calls.filter((c) => /^key/u.test(String(c[0])))).toEqual([]);
  });
});

describe("The gear and teardown", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("Enter and Space on the gear do not advance; Escape on the gear skips", () => {
    const { ui, actions, gear } = setup();
    ui.beginIntro(actions).update(st());
    gear.fire("keydown", { key: "Enter", repeat: false });
    gear.fire("keydown", { key: " ", repeat: false });
    expect(actions.advance).not.toHaveBeenCalled();
    gear.fire("keydown", { key: "Escape", repeat: false });
    expect(actions.skip).toHaveBeenCalledTimes(1);
  });

  it("destroy() during the intro leaves no keydown handler on the root", () => {
    const { ui, actions, root } = setup();
    ui.beginIntro(actions).update(st());
    ui.destroy();
    expect(root.handlers.get("keydown") ?? []).toHaveLength(0);
    root.fire("keydown", { key: "Escape", repeat: false });
    expect(actions.skip).not.toHaveBeenCalled();
  });

  it("the hand-over removes the key handler as well", () => {
    const { ui, actions, root } = setup();
    ui.beginIntro(actions).update(st({ line: "L5" }));
    ui.update(lineState("L5"));
    expect(root.handlers.get("keydown") ?? []).toHaveLength(0);
  });
});

describe("AC 5: the hand-over keeps the line node and announces nothing twice", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("full play: same node, text not written again, controls gone, Continue shown and focused, backdrop label back", () => {
    const { ui, actions, screen } = setup();
    const intro = ui.beginIntro(actions);
    intro.update(st({ beat: 5, line: "L5" }));
    const line = one(screen, "story-screen__line");
    const writes = line.writes;
    ui.update(blank);
    expect(byClass(screen, "intro-controls")).toHaveLength(1);
    ui.update(lineState("L5"));
    expect(one(screen, "story-screen__line")).toBe(line);
    expect(line.textContent).toBe("L5");
    expect(line.writes).toBe(writes);
    expect(byClass(screen, "intro-controls")).toHaveLength(0);
    expect(byClass(screen, "intro-still")).toHaveLength(0);
    const cont = one(screen, "story-screen__continue");
    expect(cont.hidden).toBe(false);
    expect(focused).toBe(cont);
    expect(one(screen, "story-screen__scene").attrs.get("aria-hidden")).not.toBe("true");
  });

  it("after a skip: line 5 is written once", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st({ line: "L2" }));
    const line = one(screen, "story-screen__line");
    const writes = line.writes;
    ui.update(lineState("L5"));
    expect(line.textContent).toBe("L5");
    expect(line.writes).toBe(writes + 1);
    expect(byClass(screen, "intro-controls")).toHaveLength(0);
  });

  it("after the hand-over Escape and Enter no longer reach the intro", () => {
    const { ui, actions, screen } = setup();
    ui.beginIntro(actions).update(st({ line: "L5" }));
    ui.update(lineState("L5"));
    const line = one(screen, "story-screen__line");
    line.fire("keydown", { key: "Escape", repeat: false });
    line.fire("keydown", { key: "Enter", repeat: false });
    expect(actions.skip).not.toHaveBeenCalled();
    expect(actions.advance).not.toHaveBeenCalled();
  });
});

describe("Owner addition: the settings gear stays reachable during the intro", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("the gear is not hidden, inert, aria-hidden or removed at any intro state, and is not inside the intro parts", () => {
    const { ui, actions, root, gear, screen } = setup();
    const intro = ui.beginIntro(actions);
    for (const s of [
      st(),
      st({ paused: true }),
      st({ phase: "transition", lineVisible: false, beat: 2 }),
      st({ beat: 3, stillShown: true }),
      st({ canPause: false }),
      st({ phase: "out", beat: 5 }),
    ]) {
      intro.update(s);
      expect(gear.parent).toBe(root);
      expect(gear.hidden).toBe(false);
      expect(gear.inert).toBe(false);
      expect(gear.disabled).toBe(false);
      expect(gear.attrs.get("aria-hidden")).toBeUndefined();
      expect(gear.attrs.get("tabindex")).toBeUndefined();
      expect(gear.tabIndex).toBe(0);
      expect(all(screen)).not.toContain(gear);
    }
    expect(screen.inert).toBe(false);
  });
});
