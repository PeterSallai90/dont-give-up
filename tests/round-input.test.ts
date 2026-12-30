import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { attachPressInput } from "../src/minigames/round/press-input";
import { RoundEl, stubDom } from "./helpers/round-dom";

afterEach(() => vi.unstubAllGlobals());

let host: RoundEl;
let picture: RoundEl;
let button: RoundEl;
let text: RoundEl;
let outside: RoundEl;
let log: string[];
let time: number;
let ctl: AbortController;
let input: { cancel(): void };

beforeEach(() => {
  stubDom();
  host = new RoundEl("div");
  picture = new RoundEl("div");
  button = new RoundEl("button");
  text = new RoundEl("p");
  outside = new RoundEl("button");
  host.append(text, picture, button);
  log = [];
  time = 1000;
  ctl = new AbortController();
  input = attachPressInput({
    keys: host as unknown as HTMLElement,
    area: [picture, button] as unknown as HTMLElement[],
    button: button as unknown as HTMLButtonElement,
    signal: ctl.signal,
    now: () => time,
    onPress: (now) => log.push("press@" + now),
    onRelease: (now) => log.push("release@" + now),
  });
});

const pointer = { button: 0, isPrimary: true, pointerId: 1 };
const down = (on: RoundEl, init: Record<string, unknown> = {}): { defaultPrevented: boolean } =>
  on.fire("pointerdown", { ...pointer, ...init });
const up = (on: RoundEl, type = "pointerup"): unknown => on.fire(type, pointer);
const keyDown = (on: RoundEl, key: string, repeat = false): { defaultPrevented: boolean } =>
  on.fire("keydown", { key, code: key === " " ? "Space" : key, repeat });
const keyUp = (on: RoundEl, key: string): { defaultPrevented: boolean } =>
  on.fire("keyup", { key, code: key === " " ? "Space" : key });
const count = (what: string): number => log.filter((x) => x.startsWith(what)).length;

describe("#21 AC 8: pointer", () => {
  it.each(["picture", "button"])(
    "a press on the %s presses and releases, with the time",
    (where) => {
      const on = where === "picture" ? picture : button;
      down(on);
      time = 1600;
      up(on);
      expect(log).toEqual(["press@1000", "release@1600"]);
    },
  );
  it("a press on the text row does nothing", () => {
    down(text);
    up(text);
    text.fire("click", { detail: 1 });
    expect(log).toEqual([]);
  });
  it("only the primary button plays", () => {
    down(picture, { button: 2 });
    down(picture, { button: 1 });
    expect(log).toEqual([]);
  });
  it.each(["pointercancel", "lostpointercapture"])("%s counts as a release", (type) => {
    down(picture);
    up(picture, type);
    expect(count("release")).toBe(1);
    up(picture);
    expect(count("release")).toBe(1);
  });
  it("a second press while one is down is ignored", () => {
    down(picture);
    down(button, { pointerId: 2 });
    keyDown(host, " ");
    expect(count("press")).toBe(1);
  });
  it.each(["picture", "button"])(
    "a press on the %s counts while another finger rests outside the play area (not primary)",
    (where) => {
      const on = where === "picture" ? picture : button;
      const second = { isPrimary: false, pointerId: 2 };
      down(on, second);
      time = 1600;
      on.fire("pointerup", { ...pointer, ...second });
      expect(log).toEqual(["press@1000", "release@1600"]);
    },
  );
  it("a long press opens no context menu", () => {
    expect(picture.fire("contextmenu").defaultPrevented).toBe(true);
    expect(button.fire("contextmenu").defaultPrevented).toBe(true);
  });
});

describe("#21 AC 8: keyboard", () => {
  it.each([" ", "Enter"])("%j on the focused host presses and releases", (key) => {
    expect(keyDown(host, key).defaultPrevented).toBe(true);
    time = 1700;
    expect(keyUp(host, key).defaultPrevented).toBe(true);
    expect(log).toEqual(["press@1000", "release@1700"]);
  });
  it("works with the focus on the button, and its click afterwards adds nothing", () => {
    keyDown(button, "Enter");
    button.fire("click", { detail: 0 });
    keyUp(button, "Enter");
    time += 10;
    button.fire("click", { detail: 0 });
    expect(count("press")).toBe(1);
    expect(count("release")).toBe(1);
  });
  it("key repeat changes nothing", () => {
    keyDown(host, " ");
    keyDown(host, " ", true);
    keyDown(host, " ", true);
    keyUp(host, " ");
    expect(log).toHaveLength(2);
  });
  it("other keys do nothing", () => {
    for (const key of ["a", "Tab", "Escape"]) {
      keyDown(host, key);
      keyUp(host, key);
    }
    expect(log).toEqual([]);
  });
  it("focus leaving the host releases a held key", () => {
    keyDown(button, " ");
    button.fire("focusout", { relatedTarget: outside });
    expect(count("release")).toBe(1);
  });
  it("focus moving inside the host does not", () => {
    keyDown(host, " ");
    host.fire("focusout", { relatedTarget: button });
    expect(count("release")).toBe(0);
  });
});

describe("#21 AC 8 and 27: activation with no pointer or key held (screen reader, switch)", () => {
  it("counts as a press of zero length", () => {
    button.fire("click", { detail: 0 });
    expect(log).toEqual(["press@1000", "release@1000"]);
  });
  it("a click that follows a real press within 350 ms adds nothing", () => {
    down(button);
    up(button);
    time += 300;
    button.fire("click", { detail: 1 });
    expect(count("press")).toBe(1);
  });
  it("a click later than that counts again", () => {
    down(button);
    up(button);
    time += 400;
    button.fire("click", { detail: 0 });
    expect(count("press")).toBe(2);
    expect(count("release")).toBe(2);
  });
});

describe("#21 AC 3 and 6: cancel and abort", () => {
  it("cancel drops the press that is down: its late release is not passed on", () => {
    down(picture);
    input.cancel();
    const after = count("release");
    up(picture);
    expect(count("release")).toBe(after);
    time += 1000;
    down(picture);
    expect(count("press")).toBe(2);
  });
  /** A press on the button that a pause cancels; what comes after it is well past 350 ms. */
  const cancelledPress = (): void => {
    down(button);
    time += 100;
    input.cancel();
    time += 1000;
  };
  it("the click of the late release of a cancelled press is no new press", () => {
    cancelledPress();
    up(button);
    button.fire("click", { detail: 1 });
    expect(log).toEqual(["press@1000"]);
  });
  it("after that, a click with no press counts again", () => {
    cancelledPress();
    up(button);
    button.fire("click", { detail: 1 });
    time += 1000;
    button.fire("click", { detail: 0 });
    expect(log).toEqual(["press@1000", "press@3100", "release@3100"]);
  });
  it("a pointercancel ends the cancelled press: a later click with no press counts", () => {
    cancelledPress();
    up(button, "pointercancel");
    time += 1000;
    button.fire("click", { detail: 0 });
    expect(log).toEqual(["press@1000", "press@3100", "release@3100"]);
  });
  it("after abort nothing is heard and no listener is left", () => {
    ctl.abort();
    down(picture);
    up(picture);
    keyDown(host, " ");
    button.fire("click", { detail: 0 });
    expect(log).toEqual([]);
    for (const el of [host, picture, button]) {
      for (const [type, list] of el.handlers) expect(list, type).toHaveLength(0);
    }
  });
});
