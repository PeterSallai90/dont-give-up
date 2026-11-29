import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLanguage, t } from "../src/i18n";
import { mountStoryScreen } from "../src/ui/story-screen";

// Issue #17 AC 1, 3, 8 and 9 on the DOM layer, with a fake DOM (like story-screen-keys.test.ts).
// Fails until src/ui/tutorial-card.ts is mounted by the story screen.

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
  focus(): void {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    focused = this;
  }
  addEventListener(t: string, f: (e: unknown) => void): void {
    this.handlers.set(t, [...(this.handlers.get(t) ?? []), f]);
  }
  click(): void {
    for (const f of this.handlers.get("click") ?? []) f({});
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
  all(): FakeEl[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
  has(cls: string): boolean {
    return this.className.split(/\s+/u).includes(cls);
  }
}
let focused: FakeEl | undefined;

const KEY = "tutorial.hint.slot_costs" as const;

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig() {
  vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
  focused = undefined;
  const vm = { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() };
  const root = new FakeEl("div");
  const ui = mountStoryScreen(root as unknown as HTMLElement, vm as never);
  const all = root.all();
  const pick = (cls: string): FakeEl => {
    const f = all.find((e) => e.has(cls));
    if (!f) throw new Error(`no .${cls}`);
    return f;
  };
  const base = { scene: undefined, busy: false };
  const open = (seq = 1): void =>
    ui.update({
      ...base,
      seq,
      focus: "card",
      card: { key: KEY },
      screen: { kind: "line", text: "Where to begin?" },
    } as never);
  const closed = (seq = 2): void =>
    ui.update({
      ...base,
      seq,
      focus: "continue",
      screen: { kind: "line", text: "Where to begin?" },
    } as never);
  return { vm, root, ui, pick, open, closed, base };
}

afterEach(() => {
  vi.unstubAllGlobals();
  setLanguage("en");
});

describe("#17 AC 9: the card is a non-modal dialog outside the box and the live region", () => {
  it("role dialog, no aria-modal, name from tutorial.card.label, described by the text", () => {
    const r = rig();
    r.open();
    const card = r.pick("tutorial-card");
    const text = r.pick("tutorial-card__text");
    expect(card.attrs.get("role")).toBe("dialog");
    expect(card.attrs.has("aria-modal")).toBe(false);
    expect(card.attrs.get("aria-label")).toBe(t("tutorial.card.label"));
    const id = card.attrs.get("aria-describedby");
    expect(id).toBeTruthy();
    expect(text.attrs.get("id")).toBe(id);
    expect(text.textContent).toBe(t(KEY));
  });

  it("the card is not inside the polite live region or the story box", () => {
    const r = rig();
    r.open();
    const card = r.pick("tutorial-card");
    for (let n: FakeEl | undefined = card; n; n = n.parent) {
      expect(n.attrs.has("aria-live")).toBe(false);
      expect(n.has("story-screen__box")).toBe(false);
    }
  });

  it("AC 3: exactly one button in the card, no other control", () => {
    const r = rig();
    r.open();
    const buttons = r
      .pick("tutorial-card")
      .all()
      .filter((e) => e.tag === "button");
    expect(buttons).toHaveLength(1);
    expect(buttons[0]?.has("tutorial-card__close")).toBe(true);
    expect(buttons[0]?.textContent).toBe(t("tutorial.card.close"));
  });

  it("the card is hidden with no card in the state, visible with one", () => {
    const r = rig();
    r.closed(1);
    expect(r.pick("tutorial-card").hidden).toBe(true);
    r.open(2);
    expect(r.pick("tutorial-card").hidden).toBe(false);
    r.closed(3);
    expect(r.pick("tutorial-card").hidden).toBe(true);
  });
});

describe("#17 AC 2 and 9: box inert, focus", () => {
  it("the story box is inert while the card is open and not after", () => {
    const r = rig();
    r.open(1);
    expect(r.pick("story-screen__box").inert).toBe(true);
    r.closed(2);
    expect(r.pick("story-screen__box").inert).toBe(false);
  });

  it("focus moves to Got it on open, then to Continue after the close", () => {
    const r = rig();
    r.open(1);
    expect(focused?.has("tutorial-card__close")).toBe(true);
    r.closed(2);
    expect(focused?.has("story-screen__continue")).toBe(true);
  });

  it("focus moves to the first option after the close on a choice screen", () => {
    const r = rig();
    const options = [
      { index: 0, text: "A" },
      { index: 1, text: "B" },
    ];
    r.ui.update({
      ...r.base,
      seq: 1,
      focus: "card",
      card: { key: KEY },
      screen: { kind: "choice", text: "Where?", options },
    } as never);
    expect(focused?.has("tutorial-card__close")).toBe(true);
    r.ui.update({
      ...r.base,
      seq: 2,
      focus: "first-option",
      screen: { kind: "choice", text: "Where?", options },
    } as never);
    expect(focused?.has("story-choice")).toBe(true);
  });

  it("an update with the same seq does not steal focus back to the card", () => {
    const r = rig();
    r.open(1);
    focused = undefined;
    r.open(1);
    expect(focused).toBeUndefined();
  });
});

describe("#17 AC 2 and 8: Got it and Escape call closeCard with the repeat flag", () => {
  it("a click on Got it calls closeCard(false)", () => {
    const r = rig();
    r.open();
    r.pick("tutorial-card__close").click();
    expect(r.vm.closeCard).toHaveBeenCalledTimes(1);
    expect(r.vm.closeCard).toHaveBeenCalledWith(false);
  });

  it("a held Enter on Got it is prevented; a first Enter is not", () => {
    const r = rig();
    r.open();
    const b = r.pick("tutorial-card__close");
    for (let i = 0; i < 4; i++)
      expect(b.key({ key: "Enter", repeat: true }).defaultPrevented).toBe(true);
    expect(b.key({ key: "Enter", repeat: false }).defaultPrevented).toBe(false);
  });

  it("Escape on the card calls closeCard(false); a repeated Escape calls closeCard(true)", () => {
    const r = rig();
    r.open();
    const b = r.pick("tutorial-card__close");
    b.key({ key: "Escape", repeat: false });
    expect(r.vm.closeCard).toHaveBeenLastCalledWith(false);
    b.key({ key: "Escape", repeat: true });
    expect(r.vm.closeCard).toHaveBeenLastCalledWith(true);
  });

  it("other keys do not close the card", () => {
    const r = rig();
    r.open();
    r.pick("tutorial-card__close").key({ key: "a", repeat: false });
    r.pick("tutorial-card__close").key({ key: "Tab", repeat: false });
    expect(r.vm.closeCard).not.toHaveBeenCalled();
  });

  it("Escape outside the card (on the story box) does not close the card", () => {
    const r = rig();
    r.open();
    r.pick("story-screen__box").key({ key: "Escape", repeat: false });
    expect(r.vm.closeCard).not.toHaveBeenCalled();
  });
});

describe("#17 AC 1: a language change keeps the card open and switches its texts", () => {
  it("text, accessible name and button switch to Hungarian", () => {
    const r = rig();
    r.open(1);
    setLanguage("hu");
    r.open(1);
    const card = r.pick("tutorial-card");
    expect(card.hidden).toBe(false);
    expect(r.pick("tutorial-card__text").textContent).toBe(t(KEY, "hu"));
    expect(card.attrs.get("aria-label")).toBe(t("tutorial.card.label", "hu"));
    expect(r.pick("tutorial-card__close").textContent).toBe(t("tutorial.card.close", "hu"));
    expect(t(KEY, "hu")).not.toBe(t(KEY, "en"));
  });
});

describe("#17 AC 9: static checks of the view and the CSS", () => {
  const css = readFileSync("src/ui/ui.css", "utf8");

  it("ui.css gives the card text touch-action: pan-y and a scrolling area", () => {
    const m = /\.tutorial-card__text\s*\{([^}]*)\}/u.exec(css);
    expect(m, ".tutorial-card__text rule").not.toBeNull();
    expect(m?.[1]).toMatch(/touch-action:\s*pan-y/u);
    expect(m?.[1]).toMatch(/overflow-y:\s*auto/u);
  });

  it("ui.css hides the card with [hidden] and gives Got it a 44px target", () => {
    expect(css).toMatch(/\.tutorial-card\[hidden\]\s*\{[^}]*display:\s*none/u);
    expect(css).toMatch(/\.tutorial-card__close\s*\{[^}]*min-(?:height|width):\s*44px/u);
  });

  it("the card keeps clear of the top-right gear corner", () => {
    const m = /(?:^|\})\s*\.tutorial-card\s*\{([^}]*)\}/u.exec(css);
    expect(m, ".tutorial-card rule").not.toBeNull();
    expect(m?.[1]).toMatch(/pointer-events:\s*auto/u);
  });
});
