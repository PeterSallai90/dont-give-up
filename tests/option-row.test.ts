import { afterEach, describe, expect, it, vi } from "vitest";
import { mountSettings } from "../src/ui/settings-panel";
import { optionRow } from "../src/ui/option-row";
import { all, byClass, FakeEl, one } from "./helpers/fake-dom";

// #54 AC 11 (and #100 AC 1): the reusable option row, and the Game mode row built with it.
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

const attr = (e: FakeEl, k: string): string | null =>
  e.getAttribute(k) ?? (e as unknown as Record<string, string>)[k] ?? null;
const buttons = (n: FakeEl): FakeEl[] => all(n).filter((e) => e.tag === "button");
const pressed = (n: FakeEl): string[] =>
  buttons(n)
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent);

function build(count: 2 | 3, note2?: string): ReturnType<typeof optionRow<string>> {
  const options = ["A", "B", "C"].slice(0, count).map((v) => ({ value: v, label: "Label " + v }));
  const picks: string[] = [];
  const row = optionRow({
    id: "t-row",
    title: "Title",
    options,
    note: "Note one",
    note2,
    onPick: (v) => picks.push(v),
  });
  (row as unknown as { picks: string[] }).picks = picks;
  return row;
}

describe("#54 AC 11: the option row builder", () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (): void => {
    vi.stubGlobal("document", { createElement: (t: string) => new DomEl(t) });
  };

  it.each([2, 3] as const)("%i options: title, role group labelled by the title, buttons", (n) => {
    stub();
    const row = build(n);
    const root = row.element as unknown as FakeEl;
    expect(root.className).toContain("option-row");
    const title = one(root, "option-row__title");
    expect(title.tag).toBe("h3");
    expect(title.textContent).toBe("Title");
    expect(attr(title, "id")).toBe("t-row-title");
    const group = one(root, "option-row__group");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-labelledby")).toBe("t-row-title");
    const opts = byClass(root, "option-row__option");
    expect(opts.map((o) => o.textContent)).toEqual(["Label A", "Label B", "Label C"].slice(0, n));
    for (const o of opts) {
      expect(o.tag).toBe("button");
      expect(o.type).toBe("button");
      expect(o.hasAttribute("aria-pressed")).toBe(true);
    }
  });

  it.each([2, 3] as const)(
    "%i options: the note is tied to the group with aria-describedby",
    (n) => {
      stub();
      const one1 = build(n).element as unknown as FakeEl;
      const group = one(one1, "option-row__group");
      expect(group.getAttribute("aria-describedby")).toBe("t-row-note");
      const note = one(one1, "option-row__note");
      expect(note.tag).toBe("p");
      expect(note.textContent).toBe("Note one");
      expect(attr(note, "id")).toBe("t-row-note");
      const two = build(n, "Note two").element as unknown as FakeEl;
      expect(one(two, "option-row__group").getAttribute("aria-describedby")).toBe(
        "t-row-note t-row-note2",
      );
      const notes = byClass(two, "option-row__note");
      expect(notes.map((x) => x.textContent)).toEqual(["Note one", "Note two"]);
      expect(notes.map((x) => attr(x, "id"))).toEqual(["t-row-note", "t-row-note2"]);
    },
  );

  it("the group comes before the note, in the DOM order", () => {
    stub();
    const root = build(2).element as unknown as FakeEl;
    const order = all(root).filter((e) => /option-row__(title|group|note)\b/u.test(e.className));
    expect(order.map((e) => e.className.split(" ").pop())).toEqual([
      "option-row__title",
      "option-row__group",
      "option-row__note",
    ]);
  });

  it("setPressed leaves exactly one button pressed", () => {
    stub();
    const row = build(3);
    const root = row.element as unknown as FakeEl;
    row.setPressed("B");
    expect(pressed(root)).toEqual(["Label B"]);
    row.setPressed("C");
    expect(pressed(root)).toEqual(["Label C"]);
    expect(buttons(root).filter((b) => b.getAttribute("aria-pressed") === "false")).toHaveLength(2);
  });

  it("a click calls onPick with its value; Enter and Space are the native button click", () => {
    stub();
    const row = build(3);
    const root = row.element as unknown as FakeEl;
    byClass(root, "option-row__option")[2]?.fire("click");
    byClass(root, "option-row__option")[0]?.fire("click");
    expect((row as unknown as { picks: string[] }).picks).toEqual(["C", "A"]);
    for (const b of buttons(root)) expect(b.tabIndex).toBe(0);
  });

  it("fewer than two options throw", () => {
    stub();
    expect(() =>
      optionRow({ id: "x", title: "T", options: [], note: "n", onPick: () => {} }),
    ).toThrow();
    expect(() =>
      optionRow({
        id: "x",
        title: "T",
        options: [{ value: "a", label: "A" }],
        note: "n",
        onPick: () => {},
      }),
    ).toThrow();
  });
});

describe("#54 AC 11: the Game mode row of the settings panel", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is an option row and follows menu.mode", () => {
    vi.stubGlobal("document", { createElement: (t: string) => new DomEl(t) });
    const menu = {
      available: true,
      view: "panel",
      mode: "easy",
      showNewGame: true,
      open: vi.fn(),
      close: vi.fn(),
      setMode: vi.fn(),
      askNewGame: vi.fn(),
    };
    const root = new DomEl("div");
    const s = mountSettings(root as unknown as HTMLElement, menu as never);
    const dialog = one(root, "settings-dialog");
    const row = one(dialog, "option-row");
    const group = one(row, "option-row__group");
    expect(group.getAttribute("role")).toBe("group");
    expect(byClass(row, "option-row__option")).toHaveLength(2);
    expect(attr(one(row, "option-row__title"), "id")).toBe("settings-mode-title");
    expect(group.getAttribute("aria-labelledby")).toBe("settings-mode-title");
    expect(group.getAttribute("aria-describedby")).toBe("settings-mode-note");
    const first = pressed(row);
    expect(first).toHaveLength(1);
    byClass(row, "option-row__option")[1]?.fire("click");
    expect(menu.setMode).toHaveBeenCalledWith("normal");
    menu.mode = "normal";
    s.update();
    const second = pressed(row);
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
  });
});
