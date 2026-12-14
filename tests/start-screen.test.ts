import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "../src/i18n";
import { mountStartScreen } from "../src/ui/start-screen";
import { all, byClass, FakeEl, focus, one } from "./helpers/fake-dom";

// #54 AC 1, 2, 9: the start screen keeps its structure and behaviour under the new look.
function mount(onPick: (m: "easy" | "normal") => Promise<boolean>): FakeEl {
  vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
  const root = new FakeEl("div");
  mountStartScreen(root as unknown as HTMLElement, onPick);
  return root;
}
const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe("#54 AC 1: two equal cards", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows title, heading, two cards (easy then normal) and the note, at once", () => {
    focus.el = undefined;
    const root = mount(async () => true);
    expect(one(root, "start-screen__title").textContent).toBe(t("app.title"));
    expect(one(root, "start-screen__heading").textContent).toBe(t("mode.pick.title"));
    expect(one(root, "start-screen__note").textContent).toBe(t("mode.pick.note"));
    const cards = byClass(root, "mode-card");
    expect(cards.map((c) => one(c, "mode-card__name").textContent)).toEqual([
      t("mode.easy.name"),
      t("mode.normal.name"),
    ]);
    expect(cards.map((c) => one(c, "mode-card__hint").textContent)).toEqual([
      t("mode.easy.hint"),
      t("mode.normal.hint"),
    ]);
  });

  it("the cards have the same class and structure, none looks pre-chosen, no Start button", () => {
    focus.el = undefined;
    const root = mount(async () => true);
    const [a, b] = byClass(root, "mode-card") as [FakeEl, FakeEl];
    expect(a.className).toBe(b.className);
    expect(a.tag).toBe("button");
    expect(b.tag).toBe("button");
    expect(a.children.map((c) => c.className)).toEqual(b.children.map((c) => c.className));
    for (const c of [a, b]) {
      expect(c.hasAttribute("aria-pressed")).toBe(false);
      expect(c.type).toBe("button");
    }
    expect(all(root).filter((e) => e.tag === "button")).toHaveLength(2);
    expect(focus.el).toBeUndefined();
  });

  it("the text elements are not inside a card, and a wrapper (if any) holds no string", () => {
    const root = mount(async () => true);
    const plate = byClass(root, "start-screen__plate");
    for (const p of plate) expect(p.textContent).toBe("");
    for (const c of byClass(root, "mode-card"))
      expect(all(c).some((e) => e.className.includes("start-screen__"))).toBe(false);
  });
});

describe("#54 AC 2: picking a mode", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("a pick disables both cards and calls onPick with that mode", async () => {
    const onPick = vi.fn(() => new Promise<boolean>(() => {}));
    const root = mount(onPick);
    const cards = byClass(root, "mode-card");
    cards[1]?.fire("click");
    expect(onPick).toHaveBeenCalledWith("normal");
    expect(cards.map((c) => c.disabled)).toEqual([true, true]);
  });

  it("a false result or a rejection re-enables both cards", async () => {
    for (const result of [() => Promise.resolve(false), () => Promise.reject(new Error("x"))]) {
      const root = mount(result);
      const cards = byClass(root, "mode-card");
      cards[0]?.fire("click");
      await flush();
      expect(cards.map((c) => c.disabled)).toEqual([false, false]);
    }
  });

  it("a true result keeps both cards disabled", async () => {
    const root = mount(async () => true);
    const cards = byClass(root, "mode-card");
    cards[0]?.fire("click");
    await flush();
    expect(cards.map((c) => c.disabled)).toEqual([true, true]);
  });
});

describe("#54 AC 8, 9: the picture joins later through showArt()", () => {
  afterEach(() => vi.unstubAllGlobals());
  const mountWithHandle = (): { screen: FakeEl; handle: { showArt(): void; destroy(): void } } => {
    vi.stubGlobal("document", { createElement: (tag: string) => new FakeEl(tag) });
    const root = new FakeEl("div");
    const handle = mountStartScreen(root as unknown as HTMLElement, async () => true) as {
      showArt(): void;
      destroy(): void;
    };
    return { screen: one(root, "start-screen"), handle };
  };
  const hasArt = (e: FakeEl): boolean => e.className.split(/\s+/u).includes("start-screen--art");

  it("the screen has no start-screen--art class right after mount", () => {
    const { screen, handle } = mountWithHandle();
    expect(typeof handle.showArt).toBe("function");
    expect(hasArt(screen)).toBe(false);
  });

  it("showArt() adds start-screen--art and keeps the start-screen class", () => {
    const { screen, handle } = mountWithHandle();
    handle.showArt();
    expect(hasArt(screen)).toBe(true);
    expect(screen.className.split(/\s+/u)).toContain("start-screen");
  });

  it("showArt() after destroy() does not throw", () => {
    const { handle } = mountWithHandle();
    handle.destroy();
    expect(() => handle.showArt()).not.toThrow();
  });
});

describe("#54 AC 9: the picture is decorative and never awaited", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("nothing is awaited at mount, and any img is alt-empty and aria-hidden", () => {
    const root = mount(async () => true);
    expect(byClass(root, "mode-card")).toHaveLength(2);
    for (const img of all(root).filter((e) => e.tag === "img")) {
      expect(img.getAttribute("alt") ?? (img as unknown as { alt?: string }).alt).toBe("");
      expect(img.getAttribute("aria-hidden")).toBe("true");
    }
    const strings = all(root)
      .map((e) => e.textContent)
      .filter((s) => s !== "");
    expect(strings).toHaveLength(7);
  });
});
