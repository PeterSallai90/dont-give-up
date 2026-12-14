import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeWiring, settle } from "./helpers/main-rig";
import { control, loadLog, resetPixi } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #19 review round 2, findings B1 and M1 (and M2 at the wiring level): the real SceneDisplay,
// scene layer, intro stage and story view, wired as in src/main.ts, on a Pixi fake that keeps the
// real cache rules (an unload waits for the cached load, a load reuses it, a render with a
// destroyed texture throws). The second new game of a session must show wood_road and still 1.

// A full intro on a 100 ms frame step takes a few seconds of real time on a slow machine.
vi.setConfig({ testTimeout: 30000 });

beforeEach(() => resetPixi());

const live = (
  w: ReturnType<typeof makeWiring>,
  name: RegExp,
): { destroyed: boolean; visible: boolean }[] =>
  w
    .sprites()
    .filter((s) => name.test(s.url))
    .map((s) => ({ destroyed: s.destroyed, visible: s.visible }));
const isDefault = (u: string): boolean => /default\.svg/.test(u);

describe("M1: no default.svg for a new game", () => {
  it("the first new game requests wood_road and still 1, never default.svg", async () => {
    const w = makeWiring();
    w.startGame();
    await w.run(1500);
    expect(loadLog.some(isDefault)).toBe(false);
    expect(loadLog.some((u) => /wood_road\.svg/.test(u))).toBe(true);
    expect(loadLog.some((u) => /beat_1\.svg/.test(u))).toBe(true);
  });

  it("the second new game requests no default.svg either", async () => {
    const w = makeWiring();
    w.startGame();
    await w.run(1500);
    w.dropGame();
    await settle();
    const mark = w.mark();
    w.startGame();
    await w.run(1500);
    expect(w.loadedSince(mark).filter(isDefault)).toEqual([]);
  });
});

type Wiring = ReturnType<typeof makeWiring>;
const dropAfter: [string, (w: Wiring) => Promise<void>][] = [
  ["a finished intro", async (w) => w.run(70000, 500)],
  [
    "a skipped intro",
    async (w) => {
      await w.run(3000);
      w.intro?.skip();
      await w.run(1500);
    },
  ],
  ["the middle of the intro", async (w) => w.run(12000, 300)],
];

describe("B1: the second new game of a session", () => {
  for (const [name, play] of dropAfter) {
    it(
      "after " + name + ": wood_road and still 1 are live on screen and no render throws",
      async () => {
        const w = makeWiring();
        w.startGame();
        await play(w);
        w.dropGame();
        await settle();
        w.startGame();
        await w.run(2000);
        expect(w.app.renderErrors).toEqual([]);
        expect(live(w, /wood_road\.svg/)).toEqual([{ destroyed: false, visible: true }]);
        expect(live(w, /beat_1\.svg/)).toEqual([{ destroyed: false, visible: true }]);
        expect(w.sprites().filter((s) => s.destroyed)).toEqual([]);
      },
    );
  }

  it("a third new game works the same way", async () => {
    const w = makeWiring();
    for (let i = 0; i < 3; i++) {
      w.startGame();
      await w.run(12000, 300);
      w.dropGame();
      await settle();
    }
    w.startGame();
    await w.run(2000);
    expect(w.app.renderErrors).toEqual([]);
    expect(live(w, /wood_road\.svg/)).toEqual([{ destroyed: false, visible: true }]);
    expect(live(w, /beat_1\.svg/)).toEqual([{ destroyed: false, visible: true }]);
  });
});

describe("M2: a restart while still 1 is loading", () => {
  it("the new intro gets a live still 1, the old intro does not unload it", async () => {
    const w = makeWiring();
    control.hold.add("beat_1.svg");
    w.startGame();
    await w.run(600);
    expect(control.waiting.some((x) => /beat_1\.svg/.test(x.url))).toBe(true);
    w.dropGame();
    await settle();
    w.startGame();
    await w.run(600);
    control.open("beat_1.svg");
    await w.run(1500);
    expect(w.app.renderErrors).toEqual([]);
    expect(live(w, /beat_1\.svg/)).toEqual([{ destroyed: false, visible: true }]);
    expect(live(w, /wood_road\.svg/)).toEqual([{ destroyed: false, visible: true }]);
  });
});
