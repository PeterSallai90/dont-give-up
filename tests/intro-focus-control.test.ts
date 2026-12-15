/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountStoryScreen } from "../src/ui/story-screen";
import { byClass, FakeEl, focus, one } from "./helpers/fake-dom";
import type { IntroState } from "./helpers/intro-api";

// Issue #100 AC 3: after the settings panel closes during the intro, focus goes to the intro's
// Pause/Resume button (Next when there is no Pause: reduced motion). Plan, section 1B:
// beginIntro(...) returns { update, focusControl(): boolean }.
function setup(): { intro: any; screen: FakeEl; gear: FakeEl; ui: any } {
  vi.stubGlobal("document", { createElement: (t: string) => new FakeEl(t) });
  focus.el = undefined;
  const root = new FakeEl("div");
  const gear = new FakeEl("button");
  gear.className = "settings-gear";
  root.append(gear);
  const ui = mountStoryScreen(
    root as unknown as HTMLElement,
    { continue: vi.fn(), pick: vi.fn(), closeCard: vi.fn() },
    () => gear.focus(),
  ) as any;
  const intro = ui.beginIntro({ advance: vi.fn(), togglePause: vi.fn(), skip: vi.fn() });
  return { intro, screen: one(root, "story-screen"), gear, ui };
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

describe("AC 3: the intro view hands focus back to its own control", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("focusControl focuses Pause and returns true", () => {
    const { intro, screen, gear } = setup();
    intro.update(st());
    gear.focus();
    expect(typeof intro.focusControl).toBe("function");
    expect(intro.focusControl()).toBe(true);
    expect(focus.el).toBe(one(screen, "intro-controls__pause"));
  });

  it("while paused the same button reads Resume and takes the focus", () => {
    const { intro, screen, gear } = setup();
    intro.update(st({ paused: true }));
    gear.focus();
    expect(intro.focusControl()).toBe(true);
    expect(focus.el).toBe(one(screen, "intro-controls__pause"));
  });

  it("with reduced motion (no Pause) the focus goes to Next", () => {
    const { intro, screen, gear } = setup();
    intro.update(st({ canPause: false }));
    gear.focus();
    expect(intro.focusControl()).toBe(true);
    expect(focus.el).toBe(one(screen, "intro-controls__next"));
    expect(byClass(screen, "intro-controls__pause").every((b) => b.parent === undefined)).toBe(
      true,
    );
  });

  it("once the screen is gone (the intro is over) it returns false and moves no focus", () => {
    const { intro, gear, ui } = setup();
    intro.update(st());
    ui.destroy();
    gear.focus();
    expect(typeof intro.focusControl).toBe("function");
    expect(intro.focusControl()).toBe(false);
    expect(focus.el).toBe(gear);
  });
});
