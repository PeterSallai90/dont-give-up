/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { createSceneLayer } from "../src/render/scene-layer";
import {
  HOPE_BAND_NAMES,
  INSIDE_LOW_SHEET,
  sameSheet,
  sheetOf,
  sheetsIn,
  type HopeBand,
} from "./helpers/light";
import {
  cache,
  control,
  decodeLog,
  loadCalls,
  loadLog,
  makeApp,
  resetPixi,
  spritesOf,
} from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #76 AC 10, 11, 30, 31: the real SceneDisplay and scene layer on the strict Pixi fake. "Alive" is
// every scene texture in the Pixi cache, a load that has not landed included. The caps per phase:
// 2 at rest, 2 during a fade, 3 while a picture is being made; an overtaken load on top.

const NAMES = [
  "default",
  "cabin",
  "cabin_loft",
  "cart_camp",
  "wood_clearing",
  "wood_path",
  "wood_road",
];
const URLS = new Map(NAMES.map((n) => [n + ".svg", "/assets/" + n + "-x1.svg"]));
const url = (name: string, band?: "steady" | "bright"): string =>
  URLS.get(name + ".svg") + (band ? "#" + band : "");

const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
};

function rig() {
  const app = makeApp();
  const layer = createSceneLayer(app, URLS) as any;
  const d = new SceneDisplay<any>({
    files: new Set(URLS.keys()),
    load: ((...a: any[]) => layer.load(...a)) as any,
    show: ((...a: any[]) => layer.show(...a)) as any,
    release: (a) => layer.release(a),
    onShown() {},
    reducedMotion: () => layer.reducedMotion(),
  }) as any;
  d.keepPrevious(true);
  const alive = () => Object.keys(cache).sort();
  const want = async (id: string, band?: HopeBand, opts: object = {}) => {
    void d.want(id, "en", band ? { ...opts, band } : opts);
    await flush();
  };
  /** The fade ends. */
  const rest = async () => {
    layer.settle();
    await flush();
  };
  const shown = () =>
    spritesOf(app.stage)
      .filter((s) => s.url !== "white" && s.visible)
      .map((s) => s.url);
  /** Loads one picture with its url held, and returns what is alive in the three phases. */
  const phases = async (id: string, band: HopeBand | undefined, hold: string) => {
    control.hold.add(hold);
    await want(id, band);
    const loading = alive();
    control.open(hold);
    await flush();
    const fading = alive();
    await rest();
    return { loading, fading, resting: alive() };
  };
  return { app, layer, d, alive, want, rest, shown, phases };
}

const counts = (p: { loading: string[]; fading: string[]; resting: string[] }): number[] => [
  p.loading.length,
  p.fading.length,
  p.resting.length,
];

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  resetPixi();
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

// These rows ask for no band: they describe develop's game and were first run against develop.
describe("AC 30: scene changes keep develop's counts", () => {
  it("1 at rest before there is a previous picture, then loading 2 or 3, fade 2, rest 2", async () => {
    const r = rig();
    await r.want("cabin");
    await r.rest();
    expect(r.alive()).toHaveLength(1);
    expect(counts(await r.phases("wood_path", undefined, "wood_path"))).toEqual([2, 2, 2]);
    expect(counts(await r.phases("cart_camp", undefined, "cart_camp"))).toEqual([3, 2, 2]);
  });

  it("a change while a fade runs: 3 while loading", async () => {
    const r = rig();
    await r.want("cabin");
    await r.rest();
    await r.want("wood_path");
    expect(counts(await r.phases("cart_camp", undefined, "cart_camp"))).toEqual([3, 2, 2]);
  });

  it("an overtaken load counts on top until it lands, then is released", async () => {
    const r = rig();
    await r.want("cabin");
    await r.rest();
    await r.want("wood_path");
    await r.rest();
    control.hold.add("cart_camp");
    control.hold.add("cabin_loft");
    await r.want("cart_camp");
    await r.want("cabin_loft");
    expect(r.alive()).toHaveLength(4);
    control.open("cabin_loft");
    await flush();
    control.open("cart_camp");
    await flush();
    await r.rest();
    expect(r.alive()).toEqual([url("cabin_loft"), url("wood_path")]);
  });

  it("back to the previous picture during its fade leaves no third picture behind", async () => {
    const r = rig();
    await r.want("cabin");
    await r.rest();
    await r.want("wood_path");
    await r.want("cabin");
    await r.rest();
    expect(r.alive().length).toBeLessThanOrEqual(2);
    for (const id of ["cart_camp", "wood_clearing", "cabin_loft"]) {
      await r.want(id);
      await r.rest();
      expect(r.alive().length, id).toBeLessThanOrEqual(2);
    }
  });
});

describe("AC 30: the memory count sequences with bands", () => {
  /** The intro as main.ts plays it, then the first story want for the same picture. */
  async function newGame(r: ReturnType<typeof rig>) {
    r.d.reset(false);
    r.d.keepPrevious(false);
    await r.d.preload("cart_camp", "en", "low");
    await r.want("wood_road", "low", { fadeMs: 0 });
    await r.want("cart_camp", "low");
    await r.rest();
    r.d.keepPrevious(true);
    await r.want("cart_camp", "low");
  }

  it("new game, the Explore pick (band change 2 / 2 / 1), then wood_path (2 / 2 / 2)", async () => {
    const r = rig();
    await newGame(r);
    expect(r.alive()).toEqual([url("cart_camp")]);
    const pick = await r.phases("cart_camp", "steady", "#steady");
    expect(pick.loading).toEqual([url("cart_camp"), url("cart_camp", "steady")]);
    expect(counts(pick)).toEqual([2, 2, 1]);
    expect(r.shown()).toEqual([url("cart_camp", "steady")]);
    expect(counts(await r.phases("wood_path", "steady", "wood_path"))).toEqual([2, 2, 2]);
  });

  it("restore at a choice (a cut, 1 at rest), then a band change: 2 / 2 / 1", async () => {
    const r = rig();
    await r.want("cabin", "low", { fadeMs: 0 });
    expect(r.app.ticker.started).toBe(false);
    expect(r.alive()).toEqual([url("cabin")]);
    expect(counts(await r.phases("cabin", "steady", "#steady"))).toEqual([2, 2, 1]);
  });

  it("scene and band change in one step: the previous one goes first, 2 / 2 / 1", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    await r.want("wood_path", "low");
    await r.rest();
    const p = await r.phases("cabin_loft", "steady", "#steady");
    expect(p.loading).toEqual([url("cabin_loft", "steady"), url("wood_path")]);
    expect(counts(p)).toEqual([2, 2, 1]);
  });

  it("band change while a scene fade runs: 3 / 2 / 1", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    await r.want("wood_path", "low");
    expect(counts(await r.phases("wood_path", "steady", "#steady"))).toEqual([3, 2, 1]);
    expect(r.app.renderErrors).toEqual([]);
  });

  it("band change with default as the previous picture after a failed load: 2 / 2 / 1", async () => {
    const r = rig();
    control.fail.add("cabin");
    await r.want("cabin", "low");
    await r.rest();
    control.fail.clear();
    await r.want("wood_path", "low");
    await r.rest();
    expect(r.alive()).toEqual([url("default"), url("wood_path")]);
    expect(counts(await r.phases("wood_path", "steady", "#steady"))).toEqual([2, 2, 1]);
  });

  it.each(["default", "wood_road"])(
    "band change on %s: no load, the previous released, 1 at rest, the light moves",
    async (id) => {
      const r = rig();
      await r.want("cabin", "low");
      await r.rest();
      await r.want(id, "low");
      await r.rest();
      const loads = loadLog.length;
      await r.want(id, "steady");
      await r.rest();
      expect(loadLog).toHaveLength(loads);
      expect(r.alive()).toEqual([url(id)]);
      expect(sameSheet(sheetsIn(r.app.stage)[0], await sheetOf("steady"))).toBe("");
    },
  );

  it("back to a released place makes its picture again, at the new band", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    await r.want("wood_path", "low");
    await r.rest();
    await r.want("wood_path", "steady");
    await r.rest();
    expect(r.alive()).toEqual([url("wood_path", "steady")]);
    await r.want("cabin", "steady");
    await r.rest();
    expect(loadLog).toContain(url("cabin", "steady"));
    expect(r.shown()).toEqual([url("cabin", "steady")]);
  });

  it("without a band change the previous picture is kept, as on develop", async () => {
    const r = rig();
    await r.want("cabin", "steady");
    await r.rest();
    await r.want("wood_path", "steady");
    await r.rest();
    const loads = decodeLog.length;
    await r.want("cabin", "steady");
    await r.rest();
    expect(decodeLog).toHaveLength(loads);
    expect(r.shown()).toEqual([url("cabin", "steady")]);
  });

  it("every variant of a file is loaded at the same size", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    for (const band of ["steady", "bright", "low"] as const) {
      await r.want("cabin", band);
      await r.rest();
    }
    const sizes = loadCalls.map((c) => [c.data.width, c.data.height, c.data.resolution].join("x"));
    expect(loadCalls.length).toBeGreaterThanOrEqual(3);
    expect(new Set(sizes).size).toBe(1);
  });
});

describe("AC 31: the latest target wins", () => {
  it("band change overtaken by a scene change: the late load is on top, then released unseen", async () => {
    const r = rig();
    await r.want("cart_camp", "low");
    await r.rest();
    const late = url("cart_camp", "steady");
    control.hold.add(late);
    await r.want("cart_camp", "steady");
    await r.want("wood_path", "steady");
    expect(r.alive()).toContain(late);
    expect(r.alive().length).toBeLessThanOrEqual(3);
    await r.rest();
    control.open(late);
    await flush();
    expect(r.alive()).not.toContain(late);
    expect(r.alive().length).toBeLessThanOrEqual(2);
    expect(r.shown()).toEqual([url("wood_path", "steady")]);
    expect(r.app.renderErrors).toEqual([]);
  });

  it("band change overtaken by a second band change: the late one is never shown", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    const late = url("cabin", "steady");
    control.hold.add(late);
    await r.want("cabin", "steady");
    await r.want("cabin", "bright");
    await r.rest();
    expect(r.shown()).toEqual([url("cabin", "bright")]);
    control.open(late);
    await flush();
    expect(r.alive()).toEqual([url("cabin", "bright")]);
    expect(r.shown()).toEqual([url("cabin", "bright")]);
  });

  it("a band change during a fade destroys what was fading out", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    await r.want("cabin", "steady");
    r.app.frame(100);
    await r.want("cabin", "bright");
    expect(r.alive()).toEqual([url("cabin", "bright"), url("cabin", "steady")]);
    await r.rest();
    expect(r.alive()).toEqual([url("cabin", "bright")]);
    expect(r.app.renderErrors).toEqual([]);
  });

  it("showsOwn waits on over two band changes of one place (the family stays)", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    control.hold.add("#");
    void r.d.want("cabin", "en", { band: "steady" });
    const first: Promise<boolean> = r.d.showsOwn("cabin", "en");
    void r.d.want("cabin", "en", { band: "bright" });
    const second: Promise<boolean> = r.d.showsOwn("cabin", "en");
    await flush();
    control.open("#");
    await flush();
    await r.rest();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(r.shown()).toEqual([url("cabin", "bright")]);
  });
});

describe("AC 22 and 23: failures and the low band", () => {
  it("low is loaded exactly as develop loads it", async () => {
    const r = rig();
    await r.want("cabin", "low");
    expect(loadCalls.map((c) => [c.src, c.parser])).toEqual([[url("cabin"), "loadSvg"]]);
  });

  it("a variant that fails gives the default, with no figures over it", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    control.fail.add("#steady");
    void r.d.want("cabin", "en", { band: "steady" });
    const own: Promise<boolean> = r.d.showsOwn("cabin", "en");
    await flush();
    await r.rest();
    expect(r.shown()).toEqual([url("default")]);
    expect(await own).toBe(false);
    expect(r.alive().length).toBeLessThanOrEqual(2);
    expect(sameSheet(sheetsIn(r.app.stage)[0], await sheetOf("steady"))).toBe("");
  });

  it("the variant and the default fail: the flat colour, no light, no error", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    control.fail.add("#steady");
    control.fail.add("default");
    await r.want("cabin", "steady");
    await r.rest();
    expect(r.shown()).toEqual([]);
    expect(sheetsIn(r.app.stage)).toEqual([]);
    expect(r.app.renderErrors).toEqual([]);
  });

  it("a picture loaded ahead at a band is not decoded again when it is wanted", async () => {
    const r = rig();
    r.d.reset(false);
    await r.d.preload("cabin", "en", "bright");
    await r.want("cabin", "bright");
    await r.rest();
    expect(decodeLog).toEqual([url("cabin", "bright")]);
  });
});

describe("AC 9 and 11: the picture really shown decides the inside or outside form", () => {
  const sheet = (r: ReturnType<typeof rig>) => sheetsIn(r.app.stage)[0];

  it.each(["cabin", "cabin_loft"])("%s at low gets the inside sheet", async (id) => {
    const r = rig();
    await r.want(id, "low");
    await r.rest();
    expect(sheetsIn(r.app.stage)).toHaveLength(1);
    expect(sameSheet(sheet(r), INSIDE_LOW_SHEET)).toBe("");
  });

  it.each(["default", "cart_camp", "wood_clearing", "wood_path", "wood_road", "nowhere"])(
    "%s at low gets the outside sheet",
    async (id) => {
      const r = rig();
      await r.want("cabin", "low");
      await r.rest();
      await r.want(id, "low");
      await r.rest();
      expect(sameSheet(sheet(r), await sheetOf("low"))).toBe("");
    },
  );

  it.each(HOPE_BAND_NAMES)("a restore in the cabin at %s: a cut to its light", async (band) => {
    const r = rig();
    await r.want("cabin", band, { fadeMs: 0 });
    expect(r.app.ticker.started).toBe(false);
    const want = band === "low" ? INSIDE_LOW_SHEET : await sheetOf(band);
    expect(sameSheet(sheet(r), want)).toBe("");
  });

  it("band changes in the cabin: low, steady and back to low", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    await r.want("cabin", "steady");
    await r.rest();
    expect(sameSheet(sheet(r), await sheetOf("steady"))).toBe("");
    await r.want("cabin", "low");
    await r.rest();
    expect(sameSheet(sheet(r), INSIDE_LOW_SHEET)).toBe("");
  });

  it("the cabin picture fails: default shows with the outside light", async () => {
    const r = rig();
    await r.want("cart_camp", "low");
    await r.rest();
    control.fail.add("cabin");
    await r.want("cabin", "low");
    await r.rest();
    expect(r.shown()).toEqual([url("default")]);
    expect(sameSheet(sheet(r), await sheetOf("low"))).toBe("");
  });

  it("a light-only change in the cabin keeps the inside form", async () => {
    const r = rig();
    await r.want("cabin", "low");
    await r.rest();
    // The steady variant is still loading when the band goes back: only the light is set again.
    control.hold.add("#steady");
    await r.want("cabin", "steady");
    await r.want("cabin", "low");
    await r.rest();
    expect(r.shown()).toEqual([url("cabin")]);
    expect(sameSheet(sheet(r), INSIDE_LOW_SHEET)).toBe("");
    control.open("#steady");
    await flush();
    expect(sameSheet(sheet(r), INSIDE_LOW_SHEET)).toBe("");
  });

  it("outside to inside and back at one band keeps today's picture counts", async () => {
    const r = rig();
    await r.want("cart_camp", "low");
    await r.rest();
    expect(counts(await r.phases("wood_path", "low", "wood_path"))).toEqual([2, 2, 2]);
    expect(counts(await r.phases("cabin", "low", "cabin"))).toEqual([3, 2, 2]);
    expect(sameSheet(sheet(r), INSIDE_LOW_SHEET)).toBe("");
    const loads = decodeLog.length;
    await r.want("wood_path", "low");
    await r.rest();
    expect(decodeLog).toHaveLength(loads);
    expect(r.alive()).toHaveLength(2);
    expect(sameSheet(sheet(r), await sheetOf("low"))).toBe("");
  });

  it("back out of the cabin during its fade restores the outside light", async () => {
    const r = rig();
    await r.want("wood_path", "low");
    await r.rest();
    await r.want("cabin", "low");
    r.app.frame(100);
    await r.want("wood_path", "low");
    await r.rest();
    expect(r.shown()).toEqual([url("wood_path")]);
    expect(sameSheet(sheet(r), await sheetOf("low"))).toBe("");
    expect(r.alive().length).toBeLessThanOrEqual(2);
  });

  it("an overtaken cabin load does not bring its inside form", async () => {
    const r = rig();
    await r.want("wood_path", "low");
    await r.rest();
    control.hold.add("cabin");
    await r.want("cabin", "low");
    expect(sameSheet(sheet(r), await sheetOf("low"), "while loading")).toBe("");
    await r.want("wood_road", "low");
    control.open("cabin");
    await flush();
    await r.rest();
    expect(sameSheet(sheet(r), await sheetOf("low"))).toBe("");
  });
});
