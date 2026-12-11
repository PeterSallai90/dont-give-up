import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeWiring, settle } from "./helpers/main-rig";
import {
  control,
  filteredNodes,
  oddBlends,
  resetPixi,
  seeThrough,
  Sprite,
} from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// Issue #19, owner feedback of 2026-12-11 (addendum 3): the cart stays solid in the cross-fades 3 to
// 4 (two stills mixed in their own layer, one filter, only during the transition) and 4 to 5 (still
// 4 stays at full strength between the two backdrops). A test cannot see pixels in Node, so
// seeThrough computes from the scene tree the share of the background that shows behind a pixel
// that is opaque in both pictures. Real wiring on the strict Pixi fake, 16 ms frames.

vi.setConfig({ testTimeout: 90000, hookTimeout: 120000 });

type Wiring = ReturnType<typeof makeWiring>;
const READ = [0, 8000, 8000, 7000, 9500, 9000];
const name = (u: string): string => /(beat_\d|cart_camp|wood_road)/.exec(u)?.[1] ?? u;

interface Snap {
  see34: number;
  see45: number;
  alpha: Record<string, number>;
  order: string[];
  filters: number;
  odd: string[];
  guests: number;
  view: Record<string, string>;
  errors: number;
}
function snap(w: Wiring): Snap {
  const root = w.app.stage;
  const alpha: Record<string, number> = {};
  const view: Record<string, string> = {};
  const order: string[] = [];
  for (const s of w.sprites()) {
    if (!s.visible || s.destroyed) continue;
    const n = name(s.url);
    order.push(n);
    alpha[n] = s.alpha;
    view[n] = [s.scale, s.x, s.y].map((v) => v.toFixed(3)).join(",");
  }
  return {
    see34: seeThrough(root, [/beat_3/, /beat_4/]),
    see45: seeThrough(root, [/beat_4/, /cart_camp/]),
    alpha,
    order,
    filters: filteredNodes(root).length,
    odd: oddBlends(root),
    guests: (root.children[0]?.children ?? []).filter((c: unknown) => !(c instanceof Sprite))
      .length,
    view,
    errors: w.app.renderErrors.length,
  };
}
const inTransition = (w: Wiring, to: number): boolean => {
  const s = w.lastIntro();
  return s?.phase === "transition" && s.beat === to;
};

/** From a beat that has just come on: coarse steps, then 16 ms frames; every frame is recorded. */
async function transition(
  w: Wiring,
  from: number,
  each?: (n: number) => Promise<void>,
): Promise<Snap[]> {
  await w.run((READ[from] as number) - 900, 250);
  const frames: Snap[] = [];
  let started = false;
  for (let i = 0; i < 200; i++) {
    await w.step(16);
    const on = inTransition(w, from + 1);
    if (on) started = true;
    if (started) {
      frames.push(snap(w));
      if (each) await each(frames.length);
    }
    if (started && !on) break;
  }
  expect(started).toBe(true);
  await w.step(16);
  frames.push(snap(w));
  return frames;
}

let f12: Snap[];
let f23: Snap[];
let f34: Snap[];
let f45: Snap[];
beforeAll(async () => {
  resetPixi();
  const w = makeWiring();
  w.startGame();
  expect(await w.toBeat(1)).toBe(true);
  f12 = await transition(w, 1);
  f23 = await transition(w, 2);
  f34 = await transition(w, 3);
  f45 = await transition(w, 4);
}, 120000);
beforeEach(() => resetPixi());

describe("3 to 4: a true mix of the two stills", () => {
  it("every frame: nothing of the background shows behind the cart, the alphas add up to 1", () => {
    expect(f34.length).toBeGreaterThan(10);
    for (const f of f34) expect(f.see34).toBeLessThan(1e-6);
    const mixed = f34.filter(
      (f) => (f.alpha["beat_3"] ?? 0) > 0.1 && (f.alpha["beat_4"] ?? 0) > 0.1,
    );
    expect(mixed.length).toBeGreaterThan(5);
    for (const f of mixed)
      expect((f.alpha["beat_3"] ?? 0) + (f.alpha["beat_4"] ?? 0)).toBeCloseTo(1, 6);
  });

  it("beat 4 rises and beat 3 falls without a jump", () => {
    const a3 = f34.map((f) => f.alpha["beat_3"] ?? 0);
    const a4 = f34.map((f) => f.alpha["beat_4"] ?? 0);
    for (let i = 1; i < f34.length; i++) {
      expect(a4[i] as number).toBeGreaterThanOrEqual((a4[i - 1] as number) - 1e-9);
      expect(a3[i] as number).toBeLessThanOrEqual((a3[i - 1] as number) + 1e-9);
      expect(Math.abs((a4[i] as number) - (a4[i - 1] as number))).toBeLessThan(0.2);
      expect(Math.abs((a3[i] as number) - (a3[i - 1] as number))).toBeLessThan(0.2);
    }
  });

  it("the filter is on during the transition only; at the end nothing is left", () => {
    expect(f34.some((f) => f.filters === 1)).toBe(true);
    const last = f34[f34.length - 1] as Snap;
    expect(last.filters).toBe(0);
    expect(last.odd).toEqual([]);
    expect(last.guests).toBe(0);
    for (const f of f34) expect(f.filters).toBeLessThanOrEqual(1);
    for (const f of f34) expect(f.errors).toBe(0);
  });
});

describe("4 to 5: still 4 stays at full strength between the two backdrops", () => {
  it("every frame: nothing of the background shows behind the cart", () => {
    expect(f45.length).toBeGreaterThan(20);
    for (const f of f45) expect(f.see45).toBeLessThan(1e-6);
  });

  it("paint order is wood_road, beat_4, cart_camp, beat_5, and still 4 is at full alpha", () => {
    const four = f45.filter((f) => f.order.includes("beat_4") && f.order.includes("cart_camp"));
    expect(four.length).toBeGreaterThan(20);
    for (const f of four) {
      const kept = f.order.filter((n) =>
        ["wood_road", "beat_4", "cart_camp", "beat_5"].includes(n),
      );
      expect(kept).toEqual(
        ["wood_road", "beat_4", "cart_camp", "beat_5"].filter((n) => kept.includes(n)),
      );
      expect(f.alpha["beat_4"]).toBe(1);
    }
  });

  it("cart_camp and beat_5 rise without a jump, all three share one view", () => {
    const cart = f45.map((f) => f.alpha["cart_camp"] ?? 0);
    const five = f45.map((f) => f.alpha["beat_5"] ?? 0);
    for (let i = 1; i < f45.length; i++) {
      expect(cart[i] as number).toBeGreaterThanOrEqual((cart[i - 1] as number) - 1e-9);
      expect(five[i] as number).toBeGreaterThanOrEqual((five[i - 1] as number) - 1e-9);
      expect(Math.abs((cart[i] as number) - (cart[i - 1] as number))).toBeLessThan(0.2);
      expect(Math.abs((five[i] as number) - (five[i - 1] as number))).toBeLessThan(0.2);
    }
    for (const f of f45.filter((x) => x.order.includes("beat_4") && x.order.includes("beat_5"))) {
      expect(f.view["beat_4"]).toBe(f.view["cart_camp"]);
      expect(f.view["beat_5"]).toBe(f.view["cart_camp"]);
    }
  });

  it("no filter at all, and at the end the guest container, still 4 and wood_road are gone", () => {
    for (const f of f45) expect(f.filters).toBe(0);
    const last = f45[f45.length - 1] as Snap;
    expect(last.guests).toBe(0);
    expect(last.order).not.toContain("beat_4");
    expect(last.order).not.toContain("wood_road");
    expect(last.alpha["cart_camp"]).toBe(1);
    expect(last.odd).toEqual([]);
    for (const f of f45) expect(f.errors).toBe(0);
  });
});

describe("1 to 2 and 2 to 3 stay as they are", () => {
  it("no filter, normal blend modes, no guest", () => {
    for (const f of [...f12, ...f23]) {
      expect(f.filters).toBe(0);
      expect(f.odd).toEqual([]);
      expect(f.guests).toBe(0);
      expect(f.errors).toBe(0);
    }
  });
});

/** A new game that has reached the start of beat n's reading time. */
async function game(opts: Parameters<typeof makeWiring>[0], beat: number): Promise<Wiring> {
  const w = makeWiring(opts);
  w.startGame();
  expect(await w.toBeat(beat)).toBe(true);
  return w;
}

describe("Skip, interrupt, resize and a hitch in the middle", () => {
  for (const from of [3, 4]) {
    it(`skip in the middle of ${from} to ${from + 1}: nothing of the mix is left`, async () => {
      const w = await game({}, from);
      await transition(w, from, async (n) => {
        if (n === 6) w.intro?.skip();
      });
      expect(await w.toChoice()).toBe(true);
      await w.run(700);
      const s = snap(w);
      expect([s.filters, s.odd, s.guests, s.errors]).toEqual([0, [], 0, 0]);
      expect(s.alpha["beat_5"]).toBe(1);
    });

    it(`interrupt in the middle of ${from} to ${from + 1}: nothing of the mix is left`, async () => {
      const w = await game({}, from);
      await transition(w, from, async (n) => {
        if (n === 6) w.intro?.interrupt();
      });
      await w.run(300);
      const s = snap(w);
      expect([s.filters, s.odd, s.guests, s.errors]).toEqual([0, [], 0, 0]);
    });

    it(`resize in the middle of ${from} to ${from + 1}: still solid, one view`, async () => {
      const w = await game({}, from);
      const frames = await transition(w, from, async (n) => {
        if (n === 6) w.app.resize(844, 390);
      });
      for (const f of frames) expect(from === 3 ? f.see34 : f.see45).toBeLessThan(1e-6);
      for (const f of frames.slice(8, -2)) {
        const keys = Object.keys(f.view).filter((k) => /beat_[34]|cart_camp/.test(k));
        for (const k of keys) expect(f.view[k]).toBe(f.view[keys[0] as string]);
      }
      expect((frames[frames.length - 1] as Snap).filters).toBe(0);
      expect(w.app.renderErrors).toEqual([]);
    });
  }

  it("a 200 ms hitch near the end of 4 to 5: still 4 is 0 on the next frame, cart_camp is whole", async () => {
    const w = await game({}, 4);
    await w.run(9500 - 900, 250);
    for (let i = 0; i < 200; i++) {
      await w.step(16);
      if (snap(w).alpha["beat_5"] !== undefined && (snap(w).alpha["beat_5"] as number) > 0.8) break;
    }
    expect(inTransition(w, 5)).toBe(true);
    await w.hitch(200, 16);
    const s = snap(w);
    expect(s.order).not.toContain("beat_4");
    expect(s.guests).toBe(0);
    expect(s.alpha["cart_camp"]).toBe(1);
    expect(s.order).not.toContain("wood_road");
    expect(s.errors).toBe(0);
  });
});

describe("late or failed pictures behave as today", () => {
  it("cart_camp late or failed: still 4 fades out above, no guest, no filter, no throw", async () => {
    for (const how of ["hold", "fail"] as const) {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      control.hold.clear();
      control.fail.clear();
      (how === "hold" ? control.hold : control.fail).add("cart_camp.svg");
      const w = await game({}, 4);
      const frames = await transition(w, 4);
      for (const f of frames) {
        expect(f.guests).toBe(0);
        expect(f.filters).toBe(0);
        expect(f.errors).toBe(0);
      }
      expect((frames[frames.length - 1] as Snap).order).not.toContain("beat_4");
      control.open("cart_camp.svg");
      await w.run(1500);
      expect(w.app.renderErrors).toEqual([]);
      expect(snap(w).guests).toBe(0);
      vi.restoreAllMocks();
      resetPixi();
    }
  });

  it("still 4 late (opens in the middle) or failed: the sum never goes above 1, no throw", async () => {
    for (const how of ["hold", "fail"] as const) {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      (how === "hold" ? control.hold : control.fail).add("beat_4.svg");
      const w = await game({}, 3);
      const frames = await transition(w, 3, async (n) => {
        if (n === 10 && how === "hold") control.open("beat_4.svg");
      });
      for (const f of frames) {
        expect((f.alpha["beat_3"] ?? 0) + (f.alpha["beat_4"] ?? 0)).toBeLessThanOrEqual(1 + 1e-9);
        expect(f.errors).toBe(0);
        if (how === "fail") expect(f.filters).toBe(0);
      }
      expect((frames[frames.length - 1] as Snap).filters).toBe(0);
      vi.restoreAllMocks();
      resetPixi();
    }
  });

  it("still 5 failed: no filter, no throw, nothing left after 4 to 5", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    control.fail.add("beat_5.svg");
    const w = await game({}, 4);
    const frames = await transition(w, 4);
    for (const f of frames) {
      expect(f.filters).toBe(0);
      expect(f.errors).toBe(0);
    }
    expect((frames[frames.length - 1] as Snap).guests).toBe(0);
    vi.restoreAllMocks();
  });
});

describe("Start a new game in the middle, then a full second game", () => {
  it("in 3 to 4: the second game has wood_road and still 1 and is solid again", async () => {
    const w = await game({}, 3);
    await transition(w, 3, async (n) => {
      if (n === 6) w.dropGame();
    });
    await settle();
    expect(w.app.renderErrors).toEqual([]);
    w.startGame();
    await w.run(2000);
    const s = snap(w);
    expect(s.order).toContain("wood_road");
    expect(s.order).toContain("beat_1");
    expect([s.filters, s.guests, s.errors]).toEqual([0, 0, 0]);
    expect(w.sprites().filter((x) => x.destroyed)).toEqual([]);
    expect(await w.toBeat(3)).toBe(true);
    const frames = await transition(w, 3);
    for (const f of frames) expect(f.see34).toBeLessThan(1e-6);
    expect(frames.some((f) => f.filters === 1)).toBe(true);
  });

  it("in 4 to 5: nothing of the guest is left and the second game starts clean", async () => {
    const w = await game({}, 4);
    await transition(w, 4, async (n) => {
      if (n === 12) w.dropGame();
    });
    await settle();
    expect(w.app.renderErrors).toEqual([]);
    w.startGame();
    await w.run(2000);
    const s = snap(w);
    expect(s.order).toContain("wood_road");
    expect(s.order).toContain("beat_1");
    expect([s.filters, s.guests, s.errors]).toEqual([0, 0, 0]);
    expect(w.sprites().filter((x) => x.destroyed)).toEqual([]);
  });
});

describe("Reduced motion: a plain cut", () => {
  it("never a filter, never a blend mode, the layer is never asked for a guest", async () => {
    const w = makeWiring({ motion: false });
    w.startGame();
    for (let k = 0; k < 5; k++) {
      await w.run(400);
      const s = snap(w);
      expect([s.filters, s.odd, s.guests, s.errors]).toEqual([0, [], 0, 0]);
      w.intro?.advance(false);
    }
    await w.run(500);
    const s = snap(w);
    expect([s.filters, s.odd, s.guests]).toEqual([0, [], 0]);
    expect(w.underCalls()).toBe(0);
  });
});
