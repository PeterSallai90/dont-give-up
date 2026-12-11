/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { boardView } from "../src/game/intro-motion";
import type { IntroFrame } from "../src/game/intro-player";
import { createIntroStage } from "../src/render/intro-stage";
import { AlphaFilter, Container, filtersCreated } from "./helpers/fake-pixi";

vi.mock("pixi.js", async () => await import("./helpers/fake-pixi"));

// Issue #19, owner feedback of 2026-12-11 (addendum 3): what is the same in two pictures stays
// solid. 3 to 4: the two stills are mixed in their own layer (one AlphaFilter, blend mode "add"),
// only during the transition. 4 to 5: still 4 goes between the two backdrops at full strength (a
// guest container in the scene layer, asked for with layer.under). The stage is tested on the fake
// Pixi with a hand-made layer.

beforeEach(() => {
  filtersCreated.length = 0;
});

const tex = (name: string): any => ({ name, width: 2000, source: {} });
const T: Record<number, any> = { 3: tex("3"), 4: tex("4"), 5: tex("5") };

function make(under: boolean | (() => boolean) = true) {
  const listeners = new Set<() => void>();
  const renders: { filters: any[] }[] = [];
  const failRender = { on: false };
  const layerRoot = new Container();
  const views: any[] = [];
  const app: any = {
    stage: new Container(),
    screen: { width: 1000, height: 600 },
    renderer: {
      texture: {},
      on: (_e: string, f: () => void) => listeners.add(f),
      off: (_e: string, f: () => void) => listeners.delete(f),
      render: (o: any) => {
        const filters = [...(o?.container?.filters ?? [])];
        renders.push({ filters });
        if (failRender.on && filters.length > 0) throw new Error("program link failed");
      },
    },
    ticker: { started: false },
    render: vi.fn(),
  };
  const layer: any = {
    load: vi.fn((file: string) => Promise.resolve(T[Number(/beat_(\d)/.exec(file)?.[1])])),
    release: vi.fn(),
    settle: vi.fn(),
    setView: (v: unknown) => views.push(v),
    under: vi.fn((c: any) => {
      const ok = typeof under === "function" ? under() : under;
      if (ok) layerRoot.addChildAt(c, 0);
      return ok;
    }),
  };
  return { app, layer, layerRoot, listeners, renders, failRender, views };
}

/** A transition frame into beat 'to' with p of the new picture. */
const frame = (to: 4 | 5, p: number, alphaOld = 1 - p): IntroFrame =>
  ({
    beat: to,
    stills: [
      { beat: to - 1, alpha: alphaOld },
      { beat: to, alpha: p },
    ],
    white: 0,
    motion: { from: { beat: to - 1, t: 5000 }, to: { beat: to, t: 0 }, mix: p },
  }) as unknown as IntroFrame;
/** A frame of one beat at rest. */
const rest = (beat: number, alpha = 1): IntroFrame =>
  ({
    beat,
    stills: [{ beat, alpha }],
    white: 0,
    motion: { from: { beat, t: Infinity }, to: { beat, t: Infinity }, mix: 0 },
  }) as unknown as IntroFrame;
const all =
  (t: Record<number, any> = T) =>
  (b: number) =>
    t[b];
const find = (root: any, texture: any): any => {
  const walk = (n: any): any => {
    for (const c of n.children) {
      if (c.destroyed) continue;
      if (c.texture === texture) return c;
      const f = walk(c);
      if (f) return f;
    }
    return undefined;
  };
  return walk(root);
};
const filtered = (root: any): any[] => {
  const out: any[] = [];
  const walk = (n: any) => {
    for (const c of n.children) {
      if (Array.isArray(c.filters) && c.filters.length > 0) out.push(c);
      walk(c);
    }
  };
  walk(root);
  return out;
};

describe("3 to 4: a true mix of the two stills", () => {
  it("halfway: one AlphaFilter (alpha 1) on the still container, both stills add up in it", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(4, 0.5), all());
    const stills = m.app.stage.children[0];
    expect(stills.filters).toHaveLength(1);
    expect(stills.filters[0]).toBeInstanceOf(AlphaFilter);
    expect(stills.filters[0].alpha).toBe(1);
    const [s3, s4] = [find(stills, T[3]), find(stills, T[4])];
    expect([s3.blendMode, s4.blendMode]).toEqual(["add", "add"]);
    expect([s3.alpha, s4.alpha]).toEqual([0.5, 0.5]);
    expect(filtersCreated).toHaveLength(1);
  });

  it('the filter keeps the resolution of the screen: made with resolution "inherit"', () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(4, 0.5), all());
    expect(filtersCreated).toHaveLength(1);
    expect(filtersCreated[0]?.options).toMatchObject({ resolution: "inherit" });
  });

  it("the alphas add up to 1 all the way, with one filter for the whole transition", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    const stills = m.app.stage.children[0];
    for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      stage.draw(frame(4, p), all());
      expect(find(stills, T[3]).alpha + find(stills, T[4]).alpha).toBeCloseTo(1, 9);
      expect(stills.filters).toHaveLength(1);
    }
    expect(filtersCreated).toHaveLength(1);
  });

  it("an old still that would add up to more than 1 (a late new one) is held at 1 minus the new alpha", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(4, 0.5, 0.9), all());
    const stills = m.app.stage.children[0];
    const [a3, a4] = [find(stills, T[3]).alpha, find(stills, T[4]).alpha];
    expect(a4).toBe(0.5);
    expect(a3).toBeLessThanOrEqual(0.5 + 1e-9);
    expect(a3 + a4).toBeLessThanOrEqual(1 + 1e-9);
  });

  it("after the transition, at rest on beat 4: no filter, normal blend, still 4 at full alpha", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(4, 0.5), all());
    stage.draw(rest(4), all());
    const stills = m.app.stage.children[0];
    expect(stills.filters ?? []).toHaveLength(0);
    expect(find(stills, T[4]).blendMode).toBe("normal");
    expect(find(stills, T[3])?.blendMode ?? "normal").toBe("normal");
    expect(find(stills, T[4]).alpha).toBe(1);
  });

  it("a skip or an interruption in the middle: the next frame (rest on 5) has no filter and no blend", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(4, 0.4), all());
    stage.draw(rest(5), all());
    const stills = m.app.stage.children[0];
    expect(stills.filters ?? []).toHaveLength(0);
    for (const s of stills.children) expect(s.blendMode).toBe("normal");
  });

  it("a cut (two stills but no mix) gets no filter", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    const f = frame(4, 0.5) as any;
    f.motion.mix = 0;
    stage.draw(f, all());
    expect(m.app.stage.children[0].filters ?? []).toHaveLength(0);
    expect(filtersCreated.every((x) => !m.app.stage.children[0].filters?.includes(x))).toBe(true);
  });

  it("still 3 or still 4 missing: no filter, no blend, the one that is there as the frame says", () => {
    for (const missing of [3, 4]) {
      const m = make();
      const stage = createIntroStage(m.app, m.layer);
      const t = { ...T };
      t[missing] = undefined;
      expect(() => stage.draw(frame(4, 0.5), all(t))).not.toThrow();
      const stills = m.app.stage.children[0];
      expect(stills.filters ?? []).toHaveLength(0);
      for (const s of stills.children) expect(s.blendMode).toBe("normal");
    }
  });

  it("the filter goes on when the late still lands in the middle, and the sum stays at most 1", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    const t = { ...T };
    t[4] = undefined;
    stage.draw(frame(4, 0.3), all(t));
    expect(m.app.stage.children[0].filters ?? []).toHaveLength(0);
    stage.draw(frame(4, 0.5), all());
    const stills = m.app.stage.children[0];
    expect(stills.filters).toHaveLength(1);
    expect(find(stills, T[3]).alpha + find(stills, T[4]).alpha).toBeLessThanOrEqual(1 + 1e-9);
  });

  it("1 to 2 and 2 to 3 stay as they are: no filter, normal blends, the alphas of the frame", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    const t = { 1: tex("1"), 2: tex("2"), 3: tex("3") } as Record<number, any>;
    for (const [to, p] of [
      [2, 0.5],
      [3, 0.5],
    ] as const) {
      const f = {
        beat: to,
        stills: [
          { beat: to - 1, alpha: 1 - p },
          { beat: to, alpha: p },
        ],
        white: 0,
        motion: { from: { beat: to - 1, t: 1000 }, to: { beat: to, t: 0 }, mix: p },
      } as unknown as IntroFrame;
      stage.draw(f, all(t));
      const stills = m.app.stage.children[0];
      expect(stills.filters ?? []).toHaveLength(0);
      for (const s of stills.children) expect(s.blendMode).toBe("normal");
      expect(find(stills, t[to]).alpha).toBe(p);
    }
    expect(filtersCreated).toHaveLength(0);
  });

  it("end() in the middle: nothing keeps the filter, the containers and the listener are gone", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(4, 0.5), all());
    const stills = m.app.stage.children[0];
    const sprites = [...stills.children];
    stage.end();
    expect(stills.filters ?? []).toHaveLength(0);
    for (const s of sprites) expect(s.blendMode).toBe("normal");
    expect(stills.destroyed).toBe(true);
    expect(m.app.stage.children).toEqual([]);
    expect(m.listeners.size).toBe(0);
    expect(() => stage.draw(frame(4, 0.5), all())).not.toThrow();
    expect(m.app.stage.children).toEqual([]);
  });

  it("release of a still in the middle (the game is dropped) drops its sprite, no throw", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(4, 0.5), all());
    expect(() => stage.release(T[3])).not.toThrow();
    expect(() => stage.release(T[4])).not.toThrow();
    expect(find(m.app.stage, T[3])).toBeUndefined();
    expect(find(m.app.stage, T[4])).toBeUndefined();
    expect(() => stage.end()).not.toThrow();
  });

  it("a resize in the middle: the filter stays, the view follows the new screen", () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    const f = frame(4, 0.5);
    stage.draw(f, all());
    m.app.screen.width = 500;
    m.app.screen.height = 900;
    for (const l of [...m.listeners]) l();
    const stills = m.app.stage.children[0];
    const want = boardView(500, 900, f.motion);
    expect(stills.filters).toHaveLength(1);
    expect([stills.position.x, stills.position.y, stills.scale.x]).toEqual([
      want.x,
      want.y,
      want.scale,
    ]);
    expect(m.views.at(-1)).toEqual(want);
  });

  it("the warm-up: one off-screen draw with the filter, in load(4) only", async () => {
    const m = make();
    const stage = createIntroStage(m.app, m.layer);
    for (const beat of [1, 2, 3, 5] as const) await stage.load(beat);
    expect(m.renders.filter((r) => r.filters.length > 0)).toHaveLength(0);
    await stage.load(4);
    const warm = m.renders.filter((r) => r.filters.length > 0);
    expect(warm).toHaveLength(1);
    expect(filtersCreated).toHaveLength(1);
    expect(warm[0]?.filters[0]).toBe(filtersCreated[0]);
    expect(filtersCreated[0]?.options).toMatchObject({ resolution: "inherit" });
  });

  it("a warm-up that throws still returns the texture", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const m = make();
    m.failRender.on = true;
    const stage = createIntroStage(m.app, m.layer);
    await expect(stage.load(4)).resolves.toBe(T[4]);
    vi.restoreAllMocks();
  });
});

describe("4 to 5: still 4 stays at full strength between the two backdrops", () => {
  it("the first draw of the transition asks the layer once; still 4 goes into the guest at full alpha", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(5, 0.4), all());
    expect(m.layer.under).toHaveBeenCalledTimes(1);
    const guest = m.layer.under.mock.calls[0][0];
    expect(guest).toBeInstanceOf(Container);
    expect(guest.parent).toBe(m.layerRoot);
    const s4 = find(guest, T[4]);
    expect(s4).toBeDefined();
    expect(s4.alpha).toBe(1);
    expect(s4.blendMode).toBe("normal");
    expect(find(m.app.stage.children[0], T[5]).alpha).toBe(0.4);
    expect(find(m.app.stage.children[0], T[4])).toBeUndefined();
    expect(filtered(m.app.stage)).toEqual([]);
    expect(filtered(m.layerRoot)).toEqual([]);
    expect(m.app.stage.children).toHaveLength(2);
  });

  it("still 4 keeps the alpha it had before the transition (a late 4 is not made solid)", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(5, 0.4, 0.48), all());
    const guest = m.layer.under.mock.calls[0][0];
    expect(find(guest, T[4]).alpha).toBeCloseTo(0.8, 9);
  });

  it("the guest and the still container have the same view, also after a resize", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    const f = frame(5, 0.4);
    stage.draw(f, all());
    const guest = m.layer.under.mock.calls[0][0];
    const stills = m.app.stage.children[0];
    const same = (): number[][] => [
      [guest.position.x, guest.position.y, guest.scale.x],
      [stills.position.x, stills.position.y, stills.scale.x],
    ];
    expect(same()[0]).toEqual(same()[1]);
    m.app.screen.width = 500;
    m.app.screen.height = 900;
    for (const l of [...m.listeners]) l();
    const want = boardView(500, 900, f.motion);
    expect(same()[0]).toEqual([want.x, want.y, want.scale]);
    expect(same()[1]).toEqual([want.x, want.y, want.scale]);
  });

  it("the answer holds for the whole transition: later frames do not ask again", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    for (const p of [0.2, 0.4, 0.6, 0.8]) stage.draw(frame(5, p), all());
    expect(m.layer.under).toHaveBeenCalledTimes(1);
    const guest = m.layer.under.mock.calls[0][0];
    expect(find(guest, T[4]).alpha).toBe(1);
    expect(find(m.app.stage.children[0], T[5]).alpha).toBe(0.8);
  });

  it("when cart_camp is late (under says no): still 4 fades out above, as today, no guest", () => {
    const m = make(false);
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(5, 0.4), all());
    expect(m.layer.under).toHaveBeenCalledTimes(1);
    const stills = m.app.stage.children[0];
    expect(find(stills, T[4]).alpha).toBeCloseTo(0.6, 9);
    expect(find(stills, T[5]).alpha).toBe(0.4);
    expect(m.layerRoot.children).toEqual([]);
    expect(filtered(m.app.stage)).toEqual([]);
    // it stays that way even if the backdrop comes in the middle of the dissolve
    stage.draw(frame(5, 0.6), all());
    expect(m.layer.under).toHaveBeenCalledTimes(1);
    expect(find(stills, T[4]).alpha).toBeCloseTo(0.4, 9);
    stage.draw(rest(5), all());
    expect(m.layerRoot.children).toEqual([]);
  });

  it("the end of the transition: the guest leaves the layer, the layer settles, still 4 is gone", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(5, 0.4), all());
    const guest = m.layer.under.mock.calls[0][0];
    stage.draw(frame(5, 0.9), all());
    expect(m.layer.settle).not.toHaveBeenCalled();
    stage.draw(rest(5), all());
    expect(guest.parent).toBeFalsy();
    expect(m.layerRoot.children).toEqual([]);
    expect(m.layer.settle).toHaveBeenCalled();
    expect(find(m.app.stage, T[4])?.visible ?? false).toBe(false);
    const s5 = find(m.app.stage.children[0], T[5]);
    expect([s5.alpha, s5.visible]).toEqual([1, true]);
    expect(m.layer.under).toHaveBeenCalledTimes(1);
  });

  it("end() in the middle takes the guest out of the layer before it is destroyed", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(5, 0.4), all());
    const guest = m.layer.under.mock.calls[0][0];
    stage.end();
    expect(guest.parent).toBeFalsy();
    expect(m.layerRoot.children).toEqual([]);
    expect(guest.destroyed).toBe(true);
    expect(m.app.stage.children).toEqual([]);
    expect(m.listeners.size).toBe(0);
  });

  it("release of still 4 in the middle finds its sprite in the guest", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(5, 0.4), all());
    const guest = m.layer.under.mock.calls[0][0];
    expect(() => stage.release(T[4])).not.toThrow();
    expect(find(guest, T[4])).toBeUndefined();
    expect(m.layer.release).toHaveBeenCalledWith(T[4]);
    expect(() => stage.end()).not.toThrow();
  });

  it("still 4 or still 5 missing: no throw, no filter, nothing in the layer", () => {
    for (const missing of [4, 5]) {
      const m = make(true);
      const stage = createIntroStage(m.app, m.layer);
      const t = { ...T };
      t[missing] = undefined;
      expect(() => stage.draw(frame(5, 0.4), all(t))).not.toThrow();
      expect(() => stage.draw(frame(5, 0.7), all(t))).not.toThrow();
      expect(() => stage.draw(rest(5), all(t))).not.toThrow();
      expect(filtered(m.app.stage)).toEqual([]);
      expect(m.layerRoot.children).toEqual([]);
    }
  });

  it("a later transition draw after the end (a second 4 to 5) is not asked for again at rest", () => {
    const m = make(true);
    const stage = createIntroStage(m.app, m.layer);
    stage.draw(frame(5, 0.4), all());
    stage.draw(rest(5), all());
    stage.draw(rest(5), all());
    stage.draw(rest(5), all());
    expect(m.layer.under).toHaveBeenCalledTimes(1);
  });
});
