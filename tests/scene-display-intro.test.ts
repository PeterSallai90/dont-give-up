/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { deferred, flush, type Deferred } from "./helpers/story-view-rig";

// Issue #19 AC 8 and AC 12 (backdrops): want() with options returns a promise that settles when the
// want is shown, failed or replaced; preload() holds one picture until it is wanted. ASSUMPTION on
// names: want(id, lang, { fadeMs, flatIfLate }) : Promise<void>, preload(id, lang) : Promise<void>,
// releaseHeld(). Expected to fail until src/game/scene-display.ts has them.

function make(): {
  d: any;
  loads: string[];
  pending: Map<string, Deferred<unknown>>;
  shows: { art: unknown; ms: number }[];
  released: unknown[];
} {
  const loads: string[] = [];
  const pending = new Map<string, Deferred<unknown>>();
  const shows: { art: unknown; ms: number }[] = [];
  const released: unknown[] = [];
  const d = new SceneDisplay<unknown>({
    files: new Set(["default.svg", "cart_camp.svg", "wood_road.svg"]),
    load: (f) => {
      loads.push(f);
      const x = deferred<unknown>();
      pending.set(f, x);
      return x.promise;
    },
    show: (art, ms) => shows.push({ art, ms }),
    release: (a) => released.push(a),
    onShown: () => undefined,
    reducedMotion: () => false,
  });
  return { d, loads, pending, shows, released };
}

describe("AC 8: want() with options", () => {
  it("settles when the picture is shown, with the wanted fade", async () => {
    const m = make();
    let done = false;
    void m.d.want("cart_camp", "en", { fadeMs: 800 }).then(() => (done = true));
    await flush();
    expect(done).toBe(false);
    m.pending.get("cart_camp.svg")?.resolve({ id: 1 });
    await flush();
    expect(done).toBe(true);
    expect(m.shows[m.shows.length - 1]).toEqual({ art: { id: 1 }, ms: 800 });
  });

  it("flatIfLate: a backdrop that is not ready shows the flat colour at once, the picture follows when it lands", async () => {
    const m = make();
    void m.d.want("cart_camp", "en", { fadeMs: 800, flatIfLate: true });
    await flush();
    expect(m.shows.some((s) => s.art === null)).toBe(true);
    m.pending.get("cart_camp.svg")?.resolve({ id: 2 });
    await flush();
    expect(m.shows[m.shows.length - 1]?.art).toEqual({ id: 2 });
  });

  it("a failed load settles the promise and never rejects it", async () => {
    const m = make();
    const p = m.d.want("cart_camp", "en", { fadeMs: 0 });
    await flush();
    m.pending.get("cart_camp.svg")?.reject(new Error("decode"));
    await flush();
    m.pending.get("default.svg")?.reject(new Error("decode"));
    await expect(p).resolves.toBeUndefined();
  });

  it("a replaced want settles too", async () => {
    const m = make();
    const first = m.d.want("cart_camp", "en", { fadeMs: 800 });
    await flush();
    void m.d.want("wood_road", "en");
    await expect(first).resolves.toBeUndefined();
  });

  it("without options it behaves as before: shown with the usual fade", async () => {
    const m = make();
    m.d.want("cart_camp", "en");
    await flush();
    m.pending.get("cart_camp.svg")?.resolve({ id: 3 });
    await flush();
    expect(m.shows[m.shows.length - 1]).toEqual({ art: { id: 3 }, ms: 400 });
  });
});

describe("AC 8 and AC 12: a want that overlaps another load", () => {
  it("a want for a preload still in flight joins that load: one load, one picture", async () => {
    const m = make();
    void m.d.preload("cart_camp", "en");
    await flush();
    const wanted = m.d.want("cart_camp", "en", { fadeMs: 800 });
    await flush();
    expect(m.loads.filter((f) => f === "cart_camp.svg")).toHaveLength(1);
    m.pending.get("cart_camp.svg")?.resolve({ id: 6 });
    await wanted;
    expect(m.shows[m.shows.length - 1]).toEqual({ art: { id: 6 }, ms: 800 });
    expect(m.released).toEqual([]);
  });

  it("a second want for the picture already wanted keeps the load and takes the newer fade (Skip is not 800 ms)", async () => {
    const m = make();
    const first = m.d.want("cart_camp", "en", { fadeMs: 800, flatIfLate: true });
    await flush();
    const second = m.d.want("cart_camp", "en", { fadeMs: 0, flatIfLate: true });
    await flush();
    expect(m.loads.filter((f) => f === "cart_camp.svg")).toHaveLength(1);
    m.pending.get("cart_camp.svg")?.resolve({ id: 7 });
    await Promise.all([first, second]);
    expect(m.shows[m.shows.length - 1]).toEqual({ art: { id: 7 }, ms: 0 });
  });
});

describe("AC 12: preload holds one picture and want takes it over without a second load", () => {
  it("preload then want loads the file once and shows the same picture", async () => {
    const m = make();
    const pre = m.d.preload("cart_camp", "en");
    await flush();
    m.pending.get("cart_camp.svg")?.resolve({ id: 4 });
    await pre;
    void m.d.want("cart_camp", "en", { fadeMs: 800 });
    await flush();
    expect(m.loads.filter((f) => f === "cart_camp.svg")).toHaveLength(1);
    expect(m.shows[m.shows.length - 1]).toEqual({ art: { id: 4 }, ms: 800 });
    expect(m.released).toEqual([]);
  });

  it("releaseHeld and reset release a picture that was preloaded and never wanted", async () => {
    for (const how of ["releaseHeld", "reset"] as const) {
      const m = make();
      const pre = m.d.preload("cart_camp", "en");
      await flush();
      m.pending.get("cart_camp.svg")?.resolve({ id: 5 });
      await pre;
      m.d[how]();
      await flush();
      expect(m.released, how).toContainEqual({ id: 5 });
    }
  });

  it("a preload that fails settles quietly", async () => {
    const m = make();
    const pre = m.d.preload("cart_camp", "en");
    await flush();
    m.pending.get("cart_camp.svg")?.reject(new Error("x"));
    await expect(pre).resolves.toBeUndefined();
  });
});
