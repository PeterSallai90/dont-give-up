import { afterEach, describe, expect, it, vi } from "vitest";
import { layoutChoices } from "../src/ui/choice-layout";

// #139 AC 3, 4: the stack decision of one menu. A fake group and fake buttons; how many lines a
// label needs is a function of the button and of the columns that are set at that moment, so the
// test fails if the code counts before it sets the side-by-side layout.

afterEach(() => vi.unstubAllGlobals());

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function rig(count: number, linesFor: (i: number, cols: string | null) => number) {
  const attrs = new Map<string, string>();
  const style = { setProperty: vi.fn(), removeProperty: vi.fn() };
  const buttons = Array.from({ length: count }, (_, index) => ({
    index,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    style: { setProperty: vi.fn(), removeProperty: vi.fn() },
  }));
  const group = {
    style,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    removeAttribute: (k: string) => void attrs.delete(k),
    querySelectorAll: () => buttons,
  };
  let current = buttons[0];
  vi.stubGlobal("document", {
    createRange: () => ({
      selectNodeContents: (b: (typeof buttons)[number]) => void (current = b),
      getClientRects: () =>
        Array.from(
          { length: linesFor(current?.index ?? 0, attrs.get("data-cols") ?? null) },
          (_, k) => ({
            width: 100,
            top: k * 20,
          }),
        ),
    }),
  });
  return { group, attrs, buttons, style, run: () => layoutChoices(group as never) };
}

describe("#139 AC 3: the columns of the menu are one attribute", () => {
  it("1 to 5 labels of one line: data-cols is 1, 2, 3, 2, 3", () => {
    const want = [1, 2, 3, 2, 3];
    for (let n = 1; n <= 5; n++) {
      const r = rig(n, () => 1);
      expect(r.run(), "count " + n).toBe("side");
      expect(r.attrs.get("data-cols"), "count " + n).toBe(String(want[n - 1]));
    }
  });
  it("it writes no data-layout and no inline custom property (the old two-part form)", () => {
    const r = rig(3, () => 1);
    r.run();
    expect(r.attrs.has("data-layout")).toBe(false);
    expect(r.style.setProperty).not.toHaveBeenCalled();
  });
  it("the menu is the same on every call (a pure function of the labels)", () => {
    const r = rig(5, () => 2);
    r.run();
    const first = r.attrs.get("data-cols");
    r.run();
    expect(r.attrs.get("data-cols")).toBe(first);
  });
});

describe("#139 AC 4: one label of three lines stacks the whole menu", () => {
  it("exactly two lines in every label keeps the columns", () => {
    const r = rig(3, () => 2);
    expect(r.run()).toBe("side");
    expect(r.attrs.get("data-cols")).toBe("3");
  });
  it("one label of three lines removes the attribute: stacked, no option switches alone", () => {
    const r = rig(3, (i) => (i === 1 ? 3 : 1));
    expect(r.run()).toBe("stacked");
    expect(r.attrs.has("data-cols")).toBe(false);
    for (const b of r.buttons) expect(b.setAttribute).not.toHaveBeenCalled();
  });
  it("the 3 + 2 case: the fifth label is long in its column, so all five stack", () => {
    const r = rig(5, (i) => (i === 4 ? 3 : 1));
    expect(r.run()).toBe("stacked");
    expect(r.attrs.has("data-cols")).toBe(false);
  });
  it("the lines are counted with the columns already set, not on the stacked menu", () => {
    // One line when stacked (no columns), three lines in the cells: only a count after the
    // columns are set sees it.
    const r = rig(2, (_i, cols) => (cols === null ? 1 : 3));
    expect(r.run()).toBe("stacked");
    expect(r.attrs.has("data-cols")).toBe(false);
  });
  it("a stacked menu decides again on the next call (resize, font load, language)", () => {
    let wide = false;
    const r = rig(3, () => (wide ? 1 : 3));
    expect(r.run()).toBe("stacked");
    wide = true;
    expect(r.run()).toBe("side");
    expect(r.attrs.get("data-cols")).toBe("3");
    wide = false;
    expect(r.run()).toBe("stacked");
    expect(r.attrs.has("data-cols")).toBe(false);
  });
  it("no options, or more than five, stack", () => {
    expect(rig(0, () => 1).run()).toBe("stacked");
    const six = rig(6, () => 1);
    expect(six.run()).toBe("stacked");
    expect(six.attrs.has("data-cols")).toBe(false);
  });
});
