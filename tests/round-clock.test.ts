import { describe, expect, it } from "vitest";
import {
  AUTO_START_MS,
  createRoundClock,
  type RoundGame,
} from "../src/minigames/round/round-clock";

interface Fake extends RoundGame {
  steps: number;
  calls: string[];
}

function fake(length = Infinity): Fake {
  const g = {
    steps: 0,
    calls: [] as string[],
    press: () => void g.calls.push("press"),
    release: () => void g.calls.push("release"),
    pause: () => void g.calls.push("pause"),
    step: () => void g.steps++,
    get done() {
      return g.steps >= length;
    },
  };
  return g;
}

/** Steps after `ms` of running, give or take the rounding of one tick. */
const about = (steps: number, ms: number): void => {
  expect(Math.abs(steps - (ms * 60) / 1000)).toBeLessThanOrEqual(1);
};

describe("#21 AC 2: the clock starts at the first press, or by itself after 5 s", () => {
  it("5 s", () => {
    expect(AUTO_START_MS).toBe(5000);
  });
  it("waits, then starts by itself", () => {
    const g = fake();
    const c = createRoundClock(g, 1000, { startPressPlays: true });
    c.advance(5999);
    expect(c.phase).toBe("waiting");
    expect(g.steps).toBe(0);
    c.advance(6000);
    expect(c.phase).toBe("running");
    c.advance(7000);
    about(g.steps, 1000);
    expect(g.calls).toEqual([]);
  });
  it("starts at the first press and hands that press to the game", () => {
    const g = fake();
    const c = createRoundClock(g, 0, { startPressPlays: true });
    c.press(200);
    expect(c.phase).toBe("running");
    expect(g.calls).toEqual(["press"]);
    c.advance(1200);
    about(g.steps, 1000);
  });
  it("with startPressPlays false the starting press strikes nothing", () => {
    const g = fake();
    const c = createRoundClock(g, 0, { startPressPlays: false });
    c.press(200);
    expect(c.phase).toBe("running");
    expect(g.calls).not.toContain("press");
    c.release(250);
    c.press(300);
    expect(g.calls).toContain("press");
  });
  it("runs the due ticks before a press or release", () => {
    const g = fake();
    const seen: number[] = [];
    g.release = () => void seen.push(g.steps);
    const c = createRoundClock(g, 0, { startPressPlays: true });
    c.press(0);
    c.release(1000);
    about(seen[0] as number, 1000);
  });
  it("ends when the game is done: no more steps, presses ignored", () => {
    const g = fake(30);
    const c = createRoundClock(g, 0, { startPressPlays: true });
    c.press(0);
    c.advance(10_000);
    expect(c.phase).toBe("done");
    expect(g.steps).toBe(30);
    c.press(11_000);
    c.setPaused(true, 11_100);
    c.setPaused(false, 11_200);
    c.advance(30_000);
    expect(c.phase).toBe("done");
    expect(g.steps).toBe(30);
    expect(g.calls.filter((x) => x === "press")).toHaveLength(1);
  });
});

describe("#21 AC 3: pause", () => {
  function running(startPressPlays = true): { g: Fake; c: ReturnType<typeof createRoundClock> } {
    const g = fake();
    const c = createRoundClock(g, 0, { startPressPlays });
    c.press(0);
    c.release(100);
    c.advance(1000);
    c.setPaused(true, 1000);
    g.calls.length = 0;
    return { g, c };
  }
  it("tells the game, and clock and input stand still", () => {
    const g = fake();
    const c = createRoundClock(g, 0, { startPressPlays: true });
    c.press(0);
    c.advance(1000);
    c.setPaused(true, 1000);
    expect(g.calls).toEqual(["press", "pause"]);
    expect(c.phase).toBe("paused");
    const at = g.steps;
    c.advance(60_000);
    c.press(60_100);
    c.release(60_200);
    c.advance(70_000);
    expect(g.steps).toBe(at);
    expect(g.calls).not.toContain("release");
    expect(c.phase).toBe("paused");
  });
  it("goes on by itself 5 s after the pause ends, with no catching up", () => {
    const { g, c } = running();
    const at = g.steps;
    c.setPaused(false, 60_000);
    expect(c.phase).toBe("waiting");
    c.advance(64_999);
    expect(g.steps).toBe(at);
    c.advance(65_000);
    expect(c.phase).toBe("running");
    c.advance(66_000);
    about(g.steps - at, 1000);
  });
  it("or at the next press, which is a normal start for the fire", () => {
    const { g, c } = running();
    const at = g.steps;
    c.setPaused(false, 60_000);
    c.press(61_000);
    expect(c.phase).toBe("running");
    expect(g.calls).toContain("press");
    c.advance(62_000);
    about(g.steps - at, 1000);
  });
  it("with startPressPlays false the press that goes on strikes nothing", () => {
    const { g, c } = running(false);
    c.setPaused(false, 60_000);
    c.press(61_000);
    expect(c.phase).toBe("running");
    expect(g.calls).not.toContain("press");
  });
  it("a new pause restarts the 5 s, also before the first press", () => {
    const g = fake();
    const c = createRoundClock(g, 0, { startPressPlays: true });
    c.setPaused(true, 4000);
    c.advance(20_000);
    expect(c.phase).toBe("paused");
    c.setPaused(false, 20_000);
    c.advance(24_999);
    expect(c.phase).toBe("waiting");
    c.advance(25_000);
    expect(c.phase).toBe("running");
  });
});
