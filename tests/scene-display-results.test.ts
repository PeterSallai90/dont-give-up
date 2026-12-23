/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { createSceneLayer } from "../src/render/scene-layer";
import type { Band } from "../src/story/bands";
import type { HopeBand } from "./helpers/light";
import { patched } from "./helpers/results";
import { control, cache, loadCalls, makeApp, resetPixi, spritesOf } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #89 AC 2, 4, 6, 7 and 8: the picture request with a patch result, on the real SceneDisplay.

const FILES = new Set(["cabin.svg", "default.svg", "wood_path.svg", "cabin_loft.svg"]);
const opts = (band: HopeBand, patch?: Band): any => ({
  band,
  ...(patch ? { results: { patch } } : {}),
});
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  resetPixi();
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

function fake(o: { fail?: (key: string) => boolean; reduced?: boolean } = {}) {
  const loads: string[] = [];
  const shows: { key: string | null; fadeMs: number }[] = [];
  const d = new SceneDisplay<{ key: string }>({
    files: FILES,
    load: ((file: string, variant?: string) => {
      const key = variant === undefined ? file : file + "#" + variant;
      loads.push(key);
      if (o.fail?.(key)) return Promise.reject(new Error("no " + key));
      return Promise.resolve({ key });
    }) as any,
    show: (art, fadeMs) => shows.push({ key: art?.key ?? null, fadeMs }),
    release: () => undefined,
    onShown: () => undefined,
    reducedMotion: () => o.reduced ?? false,
  });
  const want = async (id: string, band: HopeBand, patch?: Band) => {
    await d.want(id, "en", opts(band, patch));
    await settle();
  };
  return { d, loads, shows, want };
}
const key = async (band: HopeBand, patch: Band) =>
  "cabin.svg#" + (await patched("cabin.svg", band, patch));

describe("AC 2: the patched picture is requested at once, with the usual fade", () => {
  it.each(["poor", "fair", "good"] as const)("%s: same scene and band, one new load", async (p) => {
    const r = fake();
    await r.want("cabin", "low");
    void r.d.want("cabin", "en", opts("low", p));
    // In the same step: no timer and no other load comes first.
    expect(r.loads).toEqual(["cabin.svg", await key("low", p)]);
    await settle();
    expect(r.shows.at(-1)).toEqual({ key: await key("low", p), fadeMs: 400 });
    expect(r.shows).toHaveLength(2);
  });

  it("with reduced motion it is a cut", async () => {
    const r = fake({ reduced: true });
    await r.want("cabin", "low");
    await r.want("cabin", "low", "good");
    expect(r.shows.at(-1)).toEqual({ key: await key("low", "good"), fadeMs: 0 });
  });

  it("the same result again loads and shows nothing", async () => {
    const r = fake();
    await r.want("cabin", "low", "good");
    await r.want("cabin", "low", "good");
    expect(r.loads).toEqual([await key("low", "good")]);
    expect(r.shows).toHaveLength(1);
  });
});

describe("AC 4: hope band and patch in one request", () => {
  it("one load with both, one fade, no in-between picture", async () => {
    const r = fake();
    await r.want("cabin", "low");
    await r.want("cabin", "steady", "good");
    expect(r.loads.slice(1)).toEqual([await key("steady", "good")]);
    expect(r.shows.slice(1)).toEqual([{ key: await key("steady", "good"), fadeMs: 400 }]);
  });
});

describe("AC 6: reload and New game on the display", () => {
  it("the first request after a reload is patched: no open hole first", async () => {
    const r = fake();
    await r.want("cabin", "steady", "fair");
    expect(r.loads).toEqual([await key("steady", "fair")]);
    expect(r.shows.map((s) => s.key)).toEqual([await key("steady", "fair")]);
  });

  it("reset forgets the patch: the next cabin has the open hole", async () => {
    const r = fake();
    await r.want("cabin", "low", "good");
    r.d.reset();
    await settle();
    void r.d.want("cabin", "en");
    await settle();
    expect(r.loads.at(-1)).toBe("cabin.svg");
    expect(r.loads).toContain(await key("low", "good"));
  });
});

describe("AC 7: a patched picture that fails", () => {
  it("default shows, nothing throws, the next picture request tries again", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let failing = true;
    const bad = await key("low", "good");
    const r = fake({ fail: (k) => failing && k === bad });
    await r.want("cabin", "low", "good");
    expect(r.shows.map((s) => s.key)).toEqual(["default.svg"]);
    failing = false;
    await r.want("wood_path", "low", "good");
    await r.want("cabin", "low", "good");
    expect(r.loads.filter((k) => k === bad)).toHaveLength(2);
    expect(r.shows.at(-1)?.key).toBe(bad);
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });
});

describe("AC 8: a patch keeps the picture memory within the limits", () => {
  const NAMES = ["default", "cabin", "wood_path"];
  const URLS = new Map(NAMES.map((n) => [n + ".svg", "/assets/" + n + "-x1.svg"]));
  const url = (name: string, variant?: string) =>
    URLS.get(name + ".svg") + (variant ? "#" + variant : "");

  function real() {
    const app = makeApp();
    const layer = createSceneLayer(app, URLS) as any;
    const d = new SceneDisplay<any>({
      files: new Set(URLS.keys()),
      load: ((...a: any[]) => layer.load(...a)) as any,
      show: ((...a: any[]) => layer.show(...a)) as any,
      release: (a) => layer.release(a),
      onShown() {},
      reducedMotion: () => layer.reducedMotion(),
    });
    d.keepPrevious(true);
    const alive = () => Object.keys(cache).sort();
    const want = async (id: string, patch?: Band) => {
      void d.want(id, "en", opts("low", patch));
      await settle();
    };
    const rest = async () => {
      layer.settle();
      await settle();
    };
    const shown = () =>
      spritesOf(app.stage)
        .filter((s) => s.url !== "white" && s.visible)
        .map((s) => s.url);
    /** The counts while the patched cabin is made, during its fade and at rest. */
    const phases = async () => {
      const variant = await patched("cabin.svg", "low", "good");
      control.hold.add("#");
      await want("cabin", "good");
      const loading = alive();
      control.open("#");
      await settle();
      const fading = alive();
      await rest();
      expect(shown()).toEqual([url("cabin", variant)]);
      expect(alive()).toEqual([url("cabin", variant)]);
      expect(app.renderErrors).toEqual([]);
      return { loading, fading };
    };
    return { want, rest, alive, phases };
  }

  it("with another picture kept: 2 while loading, 2 in the fade, 1 at rest", async () => {
    const r = real();
    await r.want("wood_path");
    await r.rest();
    await r.want("cabin");
    await r.rest();
    expect(r.alive()).toHaveLength(2);
    const p = await r.phases();
    expect([p.loading.length, p.fading.length]).toEqual([2, 2]);
    expect(p.loading, "the previous picture goes first").not.toContain(url("wood_path"));
  });

  it("during a running fade: 3 while loading, 2 in the fade, 1 at rest", async () => {
    const r = real();
    await r.want("wood_path");
    await r.rest();
    await r.want("cabin");
    const p = await r.phases();
    expect([p.loading.length, p.fading.length]).toEqual([3, 2]);
  });

  it("the patched picture is made at the same size as the plain one (D67)", async () => {
    const r = real();
    await r.want("cabin");
    await r.rest();
    await r.phases();
    const sizes = loadCalls.map((c) => [c.data.width, c.data.height, c.data.resolution].join("x"));
    expect(sizes).toHaveLength(2);
    expect(new Set(sizes).size).toBe(1);
  });
});
