/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../src/i18n/en.json";
import { mountStoryScreen } from "../src/ui/story-screen";
import { all, byClass, FakeEl, one } from "./helpers/fake-dom";
import type { IntroState } from "./helpers/intro-api";

// Issue #19, owner decision of 2026-12-11 (addendum 2, section 5): setOpening(state) on the story
// screen. While picture 5 stays, ONE node carries its alt text (never the cart_camp label as
// well), the low intro box stays (data-intro) until the state is off, and the box has data-choice
// while the choices are shown.
const text = en as unknown as Record<string, string>;
const ALT5 = text["intro.beat.5.alt"];
type Opening = "off" | "open" | "shown";

function setup(): {
  ui: ReturnType<typeof mountStoryScreen> & { setOpening(s: Opening): void };
  screen: FakeEl;
  box: FakeEl;
  scene: FakeEl;
} {
  vi.stubGlobal("document", { createElement: (t: string) => new FakeEl(t) });
  const root = new FakeEl("div");
  const ui = mountStoryScreen(
    root as unknown as HTMLElement,
    { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() },
    () => undefined,
  ) as any;
  const screen = one(root, "story-screen");
  return {
    ui,
    screen,
    box: one(screen, "story-screen__box"),
    scene: one(screen, "story-screen__scene"),
  };
}
const st = (o: Partial<IntroState> = {}): IntroState => ({
  beat: 5,
  phase: "beat",
  line: "L5",
  lineVisible: true,
  paused: false,
  canPause: true,
  stillShown: true,
  ...o,
});
const lineState = (seq = 1): any => ({
  screen: { kind: "line", text: "Cart line." },
  busy: false,
  scene: "cart_camp",
  focus: "continue",
  seq,
});
const choiceState = (seq = 2): any => ({
  screen: {
    kind: "choice",
    options: [
      { index: 0, text: "Stay" },
      { index: 1, text: "Explore" },
    ],
  },
  busy: false,
  scene: "cart_camp",
  focus: "first-option",
  seq,
});
const blank: any = {
  screen: { kind: "blank" },
  busy: true,
  scene: undefined,
  focus: "lines",
  seq: 0,
};
const hasIntro = (s: FakeEl): boolean => s.attrs.has("data-intro") || "intro" in s.dataset;
/** Nodes that a screen reader can reach with the alt text of picture 5. */
const exposedAlt5 = (screen: FakeEl): number =>
  all(screen).filter((n) => {
    if (n.attrs.get("aria-label") !== ALT5) return false;
    for (let p: FakeEl | undefined = n; p; p = p.parent)
      if (p.attrs.get("aria-hidden") === "true" || p.hidden) return false;
    return true;
  }).length;

afterEach(() => vi.unstubAllGlobals());

describe("AC 10: one label at a time", () => {
  it("after the intro: the backdrop node says the alt of picture 5, the intro's own node is gone", () => {
    const { ui, screen, scene } = setup();
    ui.setSceneAlt("A tilted cart in the snow.");
    const intro = ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() });
    intro.update(st());
    expect(exposedAlt5(screen)).toBe(1);
    ui.setOpening("shown");
    expect(exposedAlt5(screen)).toBeLessThanOrEqual(1);
    ui.update(blank);
    expect(exposedAlt5(screen)).toBeLessThanOrEqual(1);
    ui.update(lineState());
    expect(byClass(screen, "intro-still")).toHaveLength(0);
    expect(scene.attrs.get("aria-label")).toBe(ALT5);
    expect(scene.attrs.get("aria-hidden")).not.toBe("true");
    expect(exposedAlt5(screen)).toBe(1);
    ui.update(choiceState());
    expect(scene.attrs.get("aria-label")).toBe(ALT5);
    expect(exposedAlt5(screen)).toBe(1);
  });

  it("the picture leaves: the label of the last setSceneAlt is back", () => {
    const { ui, screen, scene } = setup();
    ui.setSceneAlt("A tilted cart in the snow.");
    ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() }).update(st());
    ui.setOpening("shown");
    ui.update(lineState());
    ui.setOpening("off");
    expect(scene.attrs.get("aria-label")).toBe("A tilted cart in the snow.");
    expect(exposedAlt5(screen)).toBe(0);
  });

  it("a backdrop label that lands meanwhile changes the stored label only", () => {
    const { ui, scene } = setup();
    ui.setSceneAlt("Old.");
    ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() }).update(st());
    ui.setOpening("shown");
    ui.update(lineState());
    ui.setSceneAlt("The cart camp label.");
    expect(scene.attrs.get("aria-label")).toBe(ALT5);
    ui.setOpening("off");
    expect(scene.attrs.get("aria-label")).toBe("The cart camp label.");
  });

  it("open (no picture yet, or it failed): the backdrop label stays", () => {
    const { ui, scene } = setup();
    ui.setSceneAlt("The cart camp label.");
    ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() }).update(st());
    ui.setOpening("open");
    ui.update(lineState());
    expect(scene.attrs.get("aria-label")).toBe("The cart camp label.");
    ui.setOpening("shown");
    expect(scene.attrs.get("aria-label")).toBe(ALT5);
  });

  it("no live region and no tab stop for the change: nothing is announced", () => {
    const { ui, scene } = setup();
    ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() }).update(st());
    ui.setOpening("shown");
    ui.update(lineState());
    expect(scene.attrs.has("aria-live")).toBe(false);
    expect(scene.attrs.has("tabindex")).toBe(false);
    expect(scene.tabIndex).toBe(0);
  });

  it("a game restored at P0-1 has no intro: the same states work", () => {
    const { ui, scene } = setup();
    ui.setSceneAlt("The cart camp label.");
    ui.update(choiceState(1));
    ui.setOpening("open");
    expect(scene.attrs.get("aria-label")).toBe("The cart camp label.");
    ui.setOpening("shown");
    expect(scene.attrs.get("aria-label")).toBe(ALT5);
    expect(scene.attrs.get("aria-hidden")).not.toBe("true");
    ui.setOpening("off");
    expect(scene.attrs.get("aria-label")).toBe("The cart camp label.");
  });
});

describe("AC 9: the low box stays while the picture stays", () => {
  it("data-intro stays through the cart lines and the choice until the state is off", () => {
    const { ui, screen } = setup();
    ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() }).update(st());
    ui.setOpening("shown");
    ui.update(lineState(1));
    expect(hasIntro(screen)).toBe(true);
    ui.update(lineState(2));
    expect(hasIntro(screen)).toBe(true);
    ui.update(choiceState(3));
    expect(hasIntro(screen)).toBe(true);
    ui.setOpening("off");
    expect(hasIntro(screen)).toBe(false);
  });

  it("also while open (the picture failed or has not come), so a late picture never moves the box", () => {
    const { ui, screen } = setup();
    ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() }).update(st());
    ui.setOpening("open");
    ui.update(lineState(1));
    ui.update(choiceState(2));
    expect(hasIntro(screen)).toBe(true);
    ui.setOpening("shown");
    expect(hasIntro(screen)).toBe(true);
    ui.setOpening("off");
    expect(hasIntro(screen)).toBe(false);
  });

  it("after a restore it is there from the first choice, with no intro mounted", () => {
    const { ui, screen } = setup();
    ui.update(choiceState(1));
    expect(hasIntro(screen)).toBe(false);
    ui.setOpening("open");
    expect(hasIntro(screen)).toBe(true);
    ui.setOpening("off");
    expect(hasIntro(screen)).toBe(false);
  });

  it("the box has data-choice while the choices are shown and not on a line", () => {
    const { ui, box } = setup();
    ui.update(lineState(1));
    expect(box.attrs.has("data-choice")).toBe(false);
    ui.update(choiceState(2));
    expect(box.attrs.has("data-choice")).toBe(true);
    ui.update(lineState(3));
    expect(box.attrs.has("data-choice")).toBe(false);
  });
});
