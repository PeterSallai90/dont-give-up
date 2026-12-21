import { describe, expect, it } from "vitest";
import { micro, shown } from "./helpers/figure-api";
import { figureRig } from "./helpers/figure-rig";

// #108 AC 1, 2, 4 and 8 on FigureDisplay (technical plan, sections 3 and 4): hold(on) keeps the
// figures that were loaded from showing until it is released (the hand-over from picture 5), the
// fourth argument of want() cuts (a restored game), and onShown reports what is really drawn.

const TRIO = shown(["mira", "lili", "dani"], "worn");
const OTHER = shown(["mira", "lili", "dani"], "mended");

describe("AC 1: a hold keeps loaded figures from showing, the release brings them in", () => {
  it("loads as usual, draws nothing, starts no fade while held", async () => {
    const r = await figureRig();
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    expect(r.loads).toHaveLength(3);
    expect(r.visible()).toEqual([]);
    expect(r.frames.flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual([]);
    expect(r.clock.starts).toBe(0);
    expect(r.released).toEqual([]);
    expect(r.violations).toEqual([]);
  });

  it("the release joins the whole group with the 0.3 s fade", async () => {
    const r = await figureRig();
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    r.d.hold(false);
    await r.land();
    const from = r.frames.length;
    r.clock.run(r.FADE * 2);
    const alphas = r.frames.slice(from).flatMap((f) => f.figures.map((x) => x.alpha));
    expect(alphas.some((a) => a > 0 && a < 1)).toBe(true);
    expect(r.visible()).toHaveLength(3);
    expect(r.last().every((f) => f.alpha === 1)).toBe(true);
    // 0.3 s: one frame of 16 ms more is allowed
    const frames = r.frames.slice(from).filter((f) => f.figures.some((x) => x.alpha < 1));
    expect(frames.length * 16).toBeLessThanOrEqual(r.FADE + 16);
    expect(r.violations).toEqual([]);
  });

  it("with reduced motion the release is a cut", async () => {
    const r = await figureRig({ reduced: true });
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    expect(r.visible()).toEqual([]);
    r.d.hold(false);
    await r.land();
    expect(r.visible()).toHaveLength(3);
    expect(r.frames.flatMap((f) => f.figures).every((f) => f.alpha === 1)).toBe(true);
  });

  it("a release before the loads land commits when they land (nothing stays stuck)", async () => {
    const r = await figureRig({ hold: true });
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    r.d.hold(false);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
    expect(r.violations).toEqual([]);
  });

  it("a release with nothing wanted does nothing, and a double hold is one hold", async () => {
    const r = await figureRig();
    r.d.hold(false);
    r.d.hold(true);
    r.d.hold(true);
    r.d.hold(false);
    expect(r.frames).toEqual([]);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
  });

  it("figures on screen stay while held, the new ones wait for the release", async () => {
    const r = await figureRig();
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    const before = r.visible();
    expect(before).toHaveLength(3);
    r.d.hold(true);
    r.d.want("cart_camp", OTHER, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toEqual(before);
    expect(r.last().every((f) => f.spec.look === "worn")).toBe(true);
    r.d.hold(false);
    await r.land();
    r.clock.run(r.FADE * 3);
    expect(r.last().every((f) => f.spec.look === "mended" && f.alpha === 1)).toBe(true);
    expect(r.violations).toEqual([]);
  });
});

describe("AC 2: a newer want, a reset, a failure and a late load never leave a hold behind", () => {
  it("a newer want drops the staged figures and releases them unseen", async () => {
    const r = await figureRig();
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    const first = [...r.created];
    expect(first).toHaveLength(3);
    r.d.want("cabin", OTHER, r.own(true));
    await r.land();
    for (const art of first) expect(r.released).toContain(art);
    expect(r.visible()).toEqual([]);
    r.d.hold(false);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
    expect(r.last().every((f) => f.spec.look === "mended")).toBe(true);
    const seen = r.frames.flatMap((f) => f.figures).filter((f) => first.includes(f.art));
    expect(seen).toEqual([]);
    expect(r.violations).toEqual([]);
  });

  it("reset ends the hold: the next want shows without a release", async () => {
    const r = await figureRig();
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    r.d.reset();
    await r.land();
    expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
    r.d.want("cabin", TRIO, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toHaveLength(3);
    expect(r.violations).toEqual([]);
  });

  it("figures that fail during a hold: the backdrop stays alone, no error", async () => {
    const r = await figureRig({ fail: ["mira", "lili", "dani"] });
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    r.d.hold(false);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect(r.visible()).toEqual([]);
    expect(r.violations).toEqual([]);
  });

  it("figures that land after a reset are released unseen, also with a hold", async () => {
    const r = await figureRig({ hold: true });
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    r.d.reset();
    await r.drain();
    r.clock.run(r.FADE * 2);
    expect(r.frames.flatMap((f) => f.figures.filter((x) => x.alpha > 0))).toEqual([]);
    expect([...r.released].sort((a, b) => a.n - b.n)).toEqual(r.created);
    expect(r.violations).toEqual([]);
  });
});

describe("AC 4: a restored game cuts", () => {
  it("want with cut joins at alpha 1 in the first frame, no fade, no clock", async () => {
    const r = await figureRig();
    r.d.want("cabin", TRIO, r.own(true), true);
    await r.land();
    expect(r.visible()).toHaveLength(3);
    expect(r.frames.flatMap((f) => f.figures).every((f) => f.alpha === 1)).toBe(true);
    expect(r.clock.starts).toBe(0);
    expect(r.violations).toEqual([]);
  });

  it("the want after a cut fades again as before", async () => {
    const r = await figureRig();
    r.d.want("cabin", TRIO, r.own(true), true);
    await r.land();
    r.d.want("wood_path", OTHER, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    const partial = r.frames.flatMap((f) => f.figures).filter((f) => f.alpha > 0 && f.alpha < 1);
    expect(partial.length).toBeGreaterThan(0);
  });
});

describe("AC 8: onShown reports the figures that stay or join, only when the list changes", () => {
  it("reports the files of a commit once, and nothing while held", async () => {
    const r = await figureRig();
    r.d.hold(true);
    r.d.want("cart_camp", TRIO, r.own(true));
    await r.land();
    expect(r.shownLog.filter((l) => l.length > 0)).toEqual([]);
    r.d.hold(false);
    await r.land();
    r.clock.run(r.FADE * 2);
    const last = r.shownLog[r.shownLog.length - 1] ?? [];
    expect([...last].sort()).toEqual(["dani", "lili", "mira"]);
    for (let i = 1; i < r.shownLog.length; i++) {
      expect(r.shownLog[i], "a repeat at " + i).not.toEqual(r.shownLog[i - 1]);
    }
  });

  it("a cover reports nobody, its end the cast again, a reset nobody", async () => {
    const r = await figureRig();
    r.d.want("cabin", TRIO, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    r.d.cover(true);
    expect(r.shownLog[r.shownLog.length - 1]).toEqual([]);
    r.d.cover(false);
    r.clock.run(r.FADE * 2);
    expect([...(r.shownLog[r.shownLog.length - 1] ?? [])].sort()).toEqual(["dani", "lili", "mira"]);
    r.d.reset();
    expect(r.shownLog[r.shownLog.length - 1]).toEqual([]);
  });

  it("figures sent away are not reported, the new ones are when they join", async () => {
    const r = await figureRig();
    r.d.want("cabin", TRIO, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    r.setHold(true);
    r.d.want("wood_path", OTHER, r.own(true));
    await micro();
    expect(r.shownLog[r.shownLog.length - 1]).toEqual([]);
    await r.land();
    r.clock.run(r.FADE * 2);
    expect([...(r.shownLog[r.shownLog.length - 1] ?? [])].sort()).toEqual(["dani", "lili", "mira"]);
  });

  it("a figure that fails to load is not reported", async () => {
    const r = await figureRig({ fail: ["dani"] });
    r.d.want("cabin", TRIO, r.own(true));
    await r.land();
    r.clock.run(r.FADE * 2);
    const last = r.shownLog[r.shownLog.length - 1] ?? [];
    expect(last).not.toContain("dani");
  });
});
