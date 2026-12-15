/* eslint-disable @typescript-eslint/no-explicit-any,
   @typescript-eslint/explicit-function-return-type */
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsMenu } from "../src/game/settings-menu";
import { mountSettings } from "../src/ui/settings-panel";
import en from "../src/i18n/en.json";
import { all, byClass, FakeEl, focus, one } from "./helpers/fake-dom";
import { bootedRunning, stored } from "./helpers/shell-rig";

// Issue #100 AC 1 (the row), AC 3 (focus after the panel closes) and AC 7 (the note of reduced
// motion; the switch stays usable). Plan, section 1B: SettingsMenu gets the optional dep
// effects: { current(), set(on), reduced() }, the getters effects and effectsReduced and
// setEffects(on); mountSettings(root, menu, returnFocus?) with a third, optional argument.
const text = en as unknown as Record<string, string>;

describe("AC 1 (logic): SettingsMenu and the extra effects switch", () => {
  async function menuWith(initial: boolean, reduced: boolean) {
    const r = await bootedRunning("easy");
    let value = initial;
    const set = vi.fn((on: boolean) => {
      value = on;
    });
    const onChange = vi.fn();
    const menu = new SettingsMenu({
      shell: r.shell,
      onChange,
      effects: { current: () => value, set, reduced: () => reduced },
    } as any) as any;
    return { r, menu, set, onChange };
  }

  it("shows the stored value and the reduced-motion flag", async () => {
    const a = await menuWith(true, false);
    expect(a.menu.effects).toBe(true);
    expect(a.menu.effectsReduced).toBe(false);
    const b = await menuWith(false, true);
    expect(b.menu.effects).toBe(false);
    expect(b.menu.effectsReduced).toBe(true);
  });

  it("setEffects calls the setter, then onChange, and the getter follows", async () => {
    const { menu, set, onChange } = await menuWith(true, false);
    menu.open();
    onChange.mockClear();
    menu.setEffects(false);
    expect(set).toHaveBeenCalledWith(false);
    expect(set.mock.invocationCallOrder[0]).toBeLessThan(onChange.mock.invocationCallOrder[0] ?? 0);
    expect(menu.effects).toBe(false);
    expect(menu.view).toBe("panel");
  });

  it("without the dependency the row has nothing to show", async () => {
    const r = await bootedRunning("easy");
    const menu = new SettingsMenu({ shell: r.shell }) as any;
    expect(menu.effects).toBeUndefined();
    expect(menu.effectsReduced).toBe(false);
  });

  it("the switch is not story state: it writes nothing into the save and calls no story step", async () => {
    const { r, menu } = await menuWith(true, false);
    const flow = r.shell.flow;
    if (!flow) throw new Error("no flow");
    await flow.next();
    const before = await stored(r.storage);
    const next = vi.spyOn(flow, "next");
    const choose = vi.spyOn(flow, "choose");
    menu.open();
    menu.setEffects(false);
    menu.setEffects(true);
    menu.close();
    expect(next).not.toHaveBeenCalled();
    expect(choose).not.toHaveBeenCalled();
    expect(await stored(r.storage)).toEqual(before);
  });
});

class DomEl extends FakeEl {
  open = false;
  innerHTML = "";
  showModal(): void {
    this.open = true;
  }
  close(): void {
    this.open = false;
  }
  querySelector(sel: string): DomEl | null {
    const id = sel.startsWith("#") ? sel.slice(1) : "";
    return (all(this).find((e) => e.getAttribute("id") === id) as DomEl | undefined) ?? null;
  }
}
const attr = (e: FakeEl, k: string): string | null => e.getAttribute(k);
const idOf = (e: FakeEl): string | null => e.getAttribute("id");

function panelMenu(over: Record<string, unknown> = {}): any {
  return {
    available: true,
    view: "panel",
    mode: "easy",
    showNewGame: true,
    effects: true,
    effectsReduced: false,
    open: vi.fn(),
    close: vi.fn(),
    setMode: vi.fn(),
    setEffects: vi.fn(),
    askNewGame: vi.fn(),
    ...over,
  };
}
function mount(
  menu: any,
  returnFocus?: () => boolean,
): { root: DomEl; s: ReturnType<typeof mountSettings> } {
  vi.stubGlobal("document", { createElement: (t: string) => new DomEl(t) });
  const root = new DomEl("div");
  const s = (mountSettings as any)(root, menu, returnFocus) as ReturnType<typeof mountSettings>;
  return { root, s };
}
const rows = (root: FakeEl): FakeEl[] => byClass(one(root, "settings-dialog"), "option-row");

describe("AC 1: the extra effects row of the settings panel", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is the second option row: under Game mode and above New game", () => {
    const { root } = mount(panelMenu());
    const list = rows(root);
    expect(list).toHaveLength(2);
    const ids = all(one(root, "settings-dialog")).map(idOf);
    expect(ids.indexOf("settings-mode-title")).toBeGreaterThan(-1);
    expect(ids.indexOf("settings-effects-title")).toBeGreaterThan(
      ids.indexOf("settings-mode-title"),
    );
    const dialogEls = all(one(root, "settings-dialog"));
    const newGame = dialogEls.find((e) => e.textContent === text["settings.newgame.button"]);
    expect(newGame).toBeDefined();
    expect(dialogEls.indexOf(newGame as FakeEl)).toBeGreaterThan(
      ids.indexOf("settings-effects-title"),
    );
  });

  it("is a role=group of two buttons On and Off, labelled by its title, with aria-pressed on each", () => {
    const { root } = mount(panelMenu());
    const row = rows(root)[1] as FakeEl;
    expect(one(row, "option-row__title").textContent).toBe(text["settings.effects.title"]);
    const group = one(row, "option-row__group");
    expect(attr(group, "role")).toBe("group");
    expect(attr(group, "aria-labelledby")).toBe("settings-effects-title");
    const buttons = byClass(row, "option-row__option");
    expect(buttons.map((b) => b.textContent)).toEqual([
      text["settings.effects.on"],
      text["settings.effects.off"],
    ]);
    for (const b of buttons) expect(["true", "false"]).toContain(attr(b, "aria-pressed"));
  });

  it.each([
    [true, ["true", "false"]],
    [false, ["false", "true"]],
  ])("with the value %s exactly the matching button is pressed", (value, want) => {
    const { root } = mount(panelMenu({ effects: value }));
    const buttons = byClass(rows(root)[1] as FakeEl, "option-row__option");
    expect(buttons.map((b) => attr(b, "aria-pressed"))).toEqual(want);
  });

  it("update() moves the pressed state with the menu value", () => {
    const menu = panelMenu({ effects: true });
    const { root, s } = mount(menu);
    menu.effects = false;
    s.update();
    const buttons = byClass(rows(root)[1] as FakeEl, "option-row__option");
    expect(buttons.map((b) => attr(b, "aria-pressed"))).toEqual(["false", "true"]);
  });

  it("a click on On or Off calls menu.setEffects with that value, and nothing else changes", () => {
    const menu = panelMenu();
    const { root } = mount(menu);
    const [on, off] = byClass(rows(root)[1] as FakeEl, "option-row__option");
    off?.fire("click");
    on?.fire("click");
    expect(menu.setEffects.mock.calls).toEqual([[false], [true]]);
    expect(menu.setMode).not.toHaveBeenCalled();
    expect(menu.askNewGame).not.toHaveBeenCalled();
  });

  it("the one-line note is tied to the group with aria-describedby", () => {
    const { root } = mount(panelMenu());
    const row = rows(root)[1] as FakeEl;
    const group = one(row, "option-row__group");
    expect(attr(group, "aria-describedby")).toBe("settings-effects-note");
    const note = all(row).find((e) => idOf(e) === "settings-effects-note");
    expect(note?.textContent).toBe(text["settings.effects.note"]);
    expect(all(row).some((e) => idOf(e) === "settings-effects-note2")).toBe(false);
  });
});

describe("AC 7 and AC 1: reduced motion shows a note line, the switch stays usable", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("with reduced motion the second note shows whenever the panel is open and is described by the group", () => {
    const { root } = mount(panelMenu({ effectsReduced: true }));
    const row = rows(root)[1] as FakeEl;
    expect(attr(one(row, "option-row__group"), "aria-describedby")).toBe(
      "settings-effects-note settings-effects-note2",
    );
    const note2 = all(row).find((e) => idOf(e) === "settings-effects-note2");
    expect(note2?.textContent).toBe(text["settings.effects.reduced"]);
  });

  it("without reduced motion there is no such line", () => {
    const { root } = mount(panelMenu({ effectsReduced: false }));
    expect(all(root).some((e) => idOf(e) === "settings-effects-note2")).toBe(false);
  });

  it("with reduced motion the buttons still work and keep the stored value", () => {
    const menu = panelMenu({ effectsReduced: true, effects: true });
    const { root } = mount(menu);
    const buttons = byClass(rows(root)[1] as FakeEl, "option-row__option");
    expect(buttons.map((b) => attr(b, "aria-pressed"))).toEqual(["true", "false"]);
    expect(buttons.every((b) => !b.disabled && attr(b, "aria-disabled") === null)).toBe(true);
    buttons[1]?.fire("click");
    expect(menu.setEffects).toHaveBeenCalledWith(false);
  });
});

describe("AC 3: focus after the panel closes during the intro", () => {
  afterEach(() => vi.unstubAllGlobals());

  function closeFlow(returnFocus?: () => boolean): FakeEl {
    const menu = panelMenu();
    const { root, s } = mount(menu, returnFocus);
    s.update();
    focus.el = undefined;
    menu.view = "closed";
    s.update();
    const gear = one(root, "settings-button");
    return gear;
  }

  it("without returnFocus the gear gets the focus, as before (#54)", () => {
    const gear = closeFlow();
    expect(focus.el).toBe(gear);
  });

  it("when returnFocus puts the focus on the intro control (returns true) the gear is not focused", () => {
    const control = new FakeEl("button");
    const gear = closeFlow(() => {
      control.focus();
      return true;
    });
    expect(focus.el).toBe(control);
    expect(focus.el).not.toBe(gear);
  });

  it("when returnFocus returns false the gear gets the focus", () => {
    const gear = closeFlow(() => false);
    expect(focus.el).toBe(gear);
  });
});
