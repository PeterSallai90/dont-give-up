import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountRoundFrame } from "../src/minigames/round/round-frame";
import { all, focus } from "./helpers/fake-dom";
import { RoundEl, stubDom } from "./helpers/round-dom";

let observers: { cb: (e: unknown[]) => void; targets: RoundEl[]; off: boolean }[];

beforeEach(() => {
  stubDom();
  observers = [];
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private readonly o;
      constructor(cb: (e: unknown[]) => void) {
        this.o = { cb, targets: [] as RoundEl[], off: false };
        observers.push(this.o);
      }
      observe(t: RoundEl): void {
        this.o.targets.push(t);
      }
      unobserve(): void {}
      disconnect(): void {
        this.o.off = true;
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

function mount(): {
  host: RoundEl;
  ctl: AbortController;
  frame: ReturnType<typeof mountRoundFrame>;
  picture: RoundEl;
  button: RoundEl;
} {
  const host = new RoundEl("div");
  const ctl = new AbortController();
  const frame = mountRoundFrame(
    { element: host as unknown as HTMLElement, signal: ctl.signal },
    { hint: "The hint.", action: "Blow" },
  );
  return {
    host,
    ctl,
    frame,
    picture: frame.picture as unknown as RoundEl,
    button: frame.button as unknown as RoundEl,
  };
}

const inside = (host: RoundEl): RoundEl[] => all(host) as RoundEl[];
const withText = (host: RoundEl, text: string): RoundEl[] =>
  inside(host).filter((x) => x.textContent === text);
const live = (host: RoundEl): RoundEl[] =>
  inside(host).filter((x) => x.getAttribute("aria-live") === "polite");
const hiddenOrGone = (host: RoundEl, el: RoundEl): boolean => {
  if (!inside(host).includes(el)) return true;
  for (let n: RoundEl | undefined = el; n && n !== host; n = n.parent as RoundEl | undefined) {
    if (n.hidden) return true;
  }
  return false;
};

describe("#21 AC 1 and 9: the round frame draws only inside the host", () => {
  it("has the hint, the picture and one button labelled with the action", () => {
    const { host, picture, button } = mount();
    expect(withText(host, "The hint.")).toHaveLength(1);
    expect(inside(host)).toContain(picture);
    expect(inside(host)).toContain(button);
    expect(button.tagName).toBe("BUTTON");
    expect(button.type).toBe("button");
    expect(button.textContent).toBe("Blow");
    expect(inside(host).filter((x) => x.tagName === "BUTTON")).toHaveLength(1);
  });
  it("the text row is not part of the picture or the button", () => {
    const { host, picture, button } = mount();
    const hint = withText(host, "The hint.")[0] as RoundEl;
    expect(picture.contains(hint)).toBe(false);
    expect(button.contains(hint)).toBe(false);
  });
});

describe("#21 AC 25: the button says whether she is blowing", () => {
  it("setPressed writes aria-pressed", () => {
    const { frame, button } = mount();
    frame.setPressed(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    frame.setPressed(false);
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("#21 AC 4: the result", () => {
  it("has an empty polite live region from the start", () => {
    const { host } = mount();
    expect(live(host)).toHaveLength(1);
    expect(live(host)[0]?.textContent).toBe("");
  });
  it("is written there once, replaces the hint, takes the button away and focuses the host", () => {
    const { host, frame, picture, button } = mount();
    const region = live(host)[0] as RoundEl;
    const writes = region.writes;
    frame.showResult("More smoke than fire.");
    expect(live(host)).toEqual([region]);
    expect(region.textContent).toBe("More smoke than fire.");
    expect(region.writes - writes).toBe(1);
    const hint = withText(host, "The hint.")[0];
    if (hint) {
      // It may stay to keep its grid cell, but it is not shown or read.
      const style = hint.style["visibility"];
      expect(
        hint.hidden ||
          style === "hidden" ||
          hint.getAttribute("aria-hidden") === "true" ||
          hint.className.includes("hidden"),
      ).toBe(true);
    }
    expect(hiddenOrGone(host, button)).toBe(true);
    expect(hiddenOrGone(host, picture), "the final picture stays").toBe(false);
    expect(focus.el).toBe(host);
  });
});

describe("#21 AC 6 and 9: the size is followed until the round is aborted", () => {
  it("onSize reports the picture size and stops on abort", () => {
    const { frame, ctl } = mount();
    const seen: [number, number][] = [];
    frame.onSize((w, h) => seen.push([w, h]));
    expect(observers.length).toBeGreaterThan(0);
    const o = observers[observers.length - 1] as (typeof observers)[number];
    const target = o.targets[0] as RoundEl;
    target.clientWidth = 500;
    target.clientHeight = 119;
    o.cb([{ target, contentRect: { width: 500, height: 119 } }]);
    expect(seen[seen.length - 1]).toEqual([500, 119]);
    ctl.abort();
    expect(observers.every((x) => x.off)).toBe(true);
  });
});

describe("#21 AC 8: a long press scrolls and selects nothing", () => {
  it("round.css switches off touch actions and text selection", () => {
    const css = readFileSync("src/minigames/round/round.css", "utf8");
    expect(css).toMatch(/touch-action:\s*none/u);
    expect(css).toMatch(/user-select:\s*none/u);
  });
});
