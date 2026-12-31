import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountRoundFrame } from "../src/minigames/round/round-frame";
import { all } from "./helpers/fake-dom";
import { RoundEl, stubDom } from "./helpers/round-dom";

// #165 AC 1 and 12: what the patch round needs of the shared frame.

beforeEach(() => {
  stubDom();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

interface Options {
  hint: string;
  action: string;
  progress?: string;
  toggle?: boolean;
}

interface Mounted {
  frame: ReturnType<typeof mountRoundFrame> & { setProgress(text: string): void };
  inside(): RoundEl[];
  button: RoundEl;
  picture: RoundEl;
  withText(text: string): RoundEl[];
}

function mount(options: Options): Mounted {
  const host = new RoundEl("div");
  const ctl = new AbortController();
  const frame = mountRoundFrame(
    { element: host as unknown as HTMLElement, signal: ctl.signal },
    options,
  ) as ReturnType<typeof mountRoundFrame> & { setProgress(text: string): void };
  const inside = (): RoundEl[] => all(host) as RoundEl[];
  return {
    frame,
    inside,
    button: frame.button as unknown as RoundEl,
    picture: frame.picture as unknown as RoundEl,
    withText: (text: string): RoundEl[] => inside().filter((x) => x.textContent === text),
  };
}

const PATCH: Options = {
  hint: "The hint.",
  action: "Strike",
  progress: "Nails 0 / 6",
  toggle: false,
};

describe("#165 AC 12: the progress label of the round frame", () => {
  it("shows in the text row, not on the picture or the button", () => {
    const g = mount(PATCH);
    expect(g.withText("Nails 0 / 6")).toHaveLength(1);
    const label = g.withText("Nails 0 / 6")[0] as RoundEl;
    expect(g.picture.contains(label)).toBe(false);
    expect(g.button.contains(label)).toBe(false);
  });
  it("is no live region and is written only on a change", () => {
    const g = mount(PATCH);
    const label = g.withText("Nails 0 / 6")[0] as RoundEl;
    expect(label.getAttribute("aria-live")).toBeFalsy();
    const writes = label.writes;
    g.frame.setProgress("Nails 0 / 6");
    expect(label.writes).toBe(writes);
    g.frame.setProgress("Nails 1 / 6");
    g.frame.setProgress("Nails 1 / 6");
    expect(label.textContent).toBe("Nails 1 / 6");
    expect(label.writes).toBe(writes + 1);
    expect(g.inside().filter((x) => x.getAttribute("aria-live") === "polite")).toHaveLength(1);
  });
  it("stays at the result", () => {
    const g = mount(PATCH);
    g.frame.setProgress("Nails 6 / 6");
    g.frame.showResult("The wind finds no way in.");
    const label = g.withText("Nails 6 / 6")[0] as RoundEl;
    expect(label).toBeDefined();
    expect(label.hidden).toBe(false);
    expect(label.style["visibility"]).not.toBe("hidden");
    expect(label.getAttribute("aria-hidden")).not.toBe("true");
  });
});

describe("#165 AC 1: Strike is not an on/off button", () => {
  it("with toggle false the button has no aria-pressed", () => {
    expect(mount(PATCH).button.getAttribute("aria-pressed") ?? null).toBeNull();
  });
  it("by default it has one, as the fire round needs", () => {
    const g = mount({ hint: "The hint.", action: "Blow" });
    expect(g.button.getAttribute("aria-pressed")).toBe("false");
  });
});
