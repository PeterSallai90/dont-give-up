import { afterEach, describe, expect, it, vi } from "vitest";
import { loadValues } from "./helpers/snow-api";
import { begin, FULL, rig } from "./helpers/snow-session-rig";

// Issue #100 AC 3 (flipping the switch during the intro), AC 6.3 (one clock, Pause, the dissolve),
// AC 6.6 (a failing snow layer) and AC 7 (reduced motion): the intro session with a fake clock and
// fake pictures that count their snow views. See tests/helpers/snow-session-rig.ts.
afterEach(() => vi.restoreAllMocks());

describe("AC 3: the switch flipped while the intro is paused by the settings panel", () => {
  it("Off removes the snow at once: every view ended once, no flake, no clock callback, never set again", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(6000);
    expect(r.live().length).toBeGreaterThan(0);
    s.interrupt();
    await r.run(100);
    expect(r.running()).toBe(false);
    s.setEffects(false);
    expect(r.live()).toHaveLength(0);
    expect(r.views.length).toBeGreaterThan(0);
    for (const v of r.views) expect(v.ends).toBe(1);
    const sets = r.totalSets();
    const made = r.views.length;
    s.togglePause();
    await r.run(3000);
    expect(r.totalSets()).toBe(sets);
    expect(r.views).toHaveLength(made);
    expect(r.live()).toHaveLength(0);
    expect(r.running()).toBe(true); // the intro itself runs on
  });

  it("On shows an empty field that starts falling only after Resume", async () => {
    const r = rig();
    const s = await begin(r, { effects: false });
    await r.run(3000);
    expect(r.views).toHaveLength(0);
    s.interrupt();
    await r.run(100);
    s.setEffects(true);
    await r.run(1000);
    expect(r.live()).toHaveLength(0);
    expect(r.running()).toBe(false);
    s.togglePause();
    await r.run(6000);
    const a = JSON.stringify(r.live());
    expect(r.live().length).toBeGreaterThan(0);
    await r.step();
    expect(JSON.stringify(r.live())).not.toBe(a);
  });

  it("Off, close, then On, close, then Resume makes the flakes move again", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(6000);
    s.interrupt();
    s.setEffects(false);
    s.togglePause();
    await r.run(1000);
    expect(r.live()).toHaveLength(0);
    s.interrupt();
    s.setEffects(true);
    s.togglePause();
    await r.run(3000);
    const a = JSON.stringify(r.live());
    expect(r.live().length).toBeGreaterThan(0);
    await r.step();
    expect(JSON.stringify(r.live())).not.toBe(a);
  });

  it("the lines, the states and their timing are the same with the snow On and Off, and Skip works", async () => {
    const on = rig();
    const off = rig();
    const a = await begin(on, { effects: true });
    const b = await begin(off, { effects: false });
    await on.run(FULL + 1500);
    await off.run(FULL + 1500);
    await a.done;
    await b.done;
    expect(on.states).toEqual(off.states);
    expect(on.handovers).toHaveLength(1);
    expect(off.handovers).toHaveLength(1);
  });

  it("flipping the switch twice during a pause changes no state of the intro", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(2000);
    s.interrupt();
    const n = r.states.length;
    s.setEffects(false);
    s.setEffects(true);
    s.setEffects(false);
    await r.run(500);
    expect(r.states).toHaveLength(n);
  });

  it("Skip with the snow On skips and settles done", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(3000);
    s.skip();
    await s.done;
    expect(r.handovers).toHaveLength(1);
  });
});

describe("AC 6.3: one clock, Pause and the dissolve", () => {
  it("the snow is stepped on the intro's own clock: while it runs there is no second callback", async () => {
    const r = rig();
    await begin(r);
    await r.run(3000);
    expect(r.starts()).toBe(1);
  });

  it("Pause and the panel (interrupt) stop the clock and freeze the flakes; Resume goes on", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(6000);
    s.togglePause();
    await r.run(100);
    expect(r.running()).toBe(false);
    const frozen = JSON.stringify(r.live());
    const sets = r.totalSets();
    await r.run(2000);
    expect(JSON.stringify(r.live())).toBe(frozen);
    expect(r.totalSets()).toBe(sets);
    s.togglePause();
    await r.run(500);
    expect(r.running()).toBe(true);
    expect(JSON.stringify(r.live())).not.toBe(frozen);
    s.interrupt();
    await r.run(100);
    expect(r.running()).toBe(false);
  });

  it("the snow is set before the picture is drawn, once per frame", async () => {
    const r = rig();
    await begin(r);
    await r.run(3000);
    const order = r.calls.filter((c) => c === "set" || c === "draw");
    expect(order.filter((c) => c === "set").length).toBeGreaterThan(10);
    const draws = order
      .map((c, i) => ({ c, i }))
      .filter((x) => x.c === "draw")
      .slice(1);
    for (const d of draws) expect(order[d.i - 1]).toBe("set");
  });

  it("the flakes move in every frame of the beat 4 to 5 dissolve, a backdrop fade end changes nothing", async () => {
    const r = rig({ holdCart: true });
    await begin(r);
    await r.until((f) => f.beat === 5 && f.motion.from.beat === 4);
    let last = JSON.stringify(r.live());
    expect(r.live().length).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) {
      await r.step();
      const now = JSON.stringify(r.live());
      expect(now).not.toBe(last);
      last = now;
    }
    // the backdrop fade ends (the promise of the backdrop call settles)
    // in the middle of the dissolve
    r.releaseCart();
    await r.step();
    expect(r.running()).toBe(true);
    for (let i = 0; i < 10; i++) {
      await r.step();
      const now = JSON.stringify(r.live());
      expect(now).not.toBe(last);
      last = now;
    }
  });

  it("after the dissolve the live count is at most the beat 5 limit, and never above the full limit before", async () => {
    const v = await loadValues();
    const r = rig();
    await begin(r);
    let max = 0;
    for (let i = 0; i < 90_000 / 16; i++) {
      const f = r.frames.at(-1);
      if (f && f.beat === 5 && f.motion.from.beat === 5) break;
      await r.step();
      max = Math.max(max, r.live().length);
      expect(r.live().length).toBeLessThanOrEqual(v.SNOW_MAX_FLAKES);
    }
    expect(max).toBeGreaterThan(v.SNOW_BEAT5_MAX);
    await r.run(500);
    expect(r.live().length).toBeLessThanOrEqual(v.SNOW_BEAT5_MAX);
  });
});

describe("AC 6.6: a snow layer that throws never stops the intro", () => {
  it.each([
    ["snow() throws", { snowThrows: true }],
    ["set throws", { setThrows: true }],
    ["render throws", { renderThrows: true }],
  ])("%s: the intro plays to the end", async (_n, opts) => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = rig(opts);
    const s = await begin(r);
    await r.run(FULL + 1500);
    await s.done;
    expect(r.handovers).toHaveLength(1);
    expect(r.states.at(-1)?.phase).toBe("done");
  });

  it("with a failing snow layer the states are the same as without snow", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const bad = rig({ snowThrows: true });
    const off = rig();
    await begin(bad);
    await begin(off, { effects: false });
    await bad.run(FULL + 1500);
    await off.run(FULL + 1500);
    expect(bad.states).toEqual(off.states);
  });

  it("a failing set does not stop the picture from being drawn", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const r = rig({ setThrows: true });
    await begin(r);
    await r.run(2000);
    expect(r.calls.filter((c) => c === "draw").length).toBeGreaterThan(20);
  });
});

describe("AC 7: reduced motion wins", () => {
  it("with motion off there is no snow view, whatever the switch says, and no clock of its own", async () => {
    const r = rig();
    const s = await begin(r, { motion: false, effects: true });
    await r.run(3000);
    s.advance();
    await r.run(500);
    expect(r.views).toHaveLength(0);
    expect(r.calls).not.toContain("snow()");
    expect(r.running()).toBe(false);
  });

  it("setEffects(true) with motion off does nothing", async () => {
    const r = rig();
    const s = await begin(r, { motion: false, effects: false });
    s.setEffects(true);
    await r.run(1000);
    expect(r.views).toHaveLength(0);
    expect(r.running()).toBe(false);
  });

  it("destroy at any time ends every snow view once and leaves no clock callback", async () => {
    const r = rig();
    const s = await begin(r);
    await r.run(6000);
    s.destroy();
    await s.done;
    for (const v of r.views) expect(v.ends).toBe(1);
    expect(r.live()).toHaveLength(0);
    expect(r.running()).toBe(false);
  });
});
