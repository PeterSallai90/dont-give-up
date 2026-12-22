import { beforeEach, describe, expect, it, vi } from "vitest";
import { SceneDisplay } from "../src/game/scene-display";
import { createSceneLayer } from "../src/render/scene-layer";
import { cache, control, makeApp, resetPixi } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #76 AC 30: a fallback that is on screen already keeps no extra user, so it can be unloaded.

const NAMES = ["default", "cabin", "wood_path", "cart_camp", "wood_clearing"];
const URLS = new Map(NAMES.map((n) => [n + ".svg", "/assets/" + n + "-x1.svg"]));

beforeEach(() => resetPixi());

describe("AC 30: the default picture after two failed loads", () => {
  it("is unloaded once later scenes have replaced it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const layer = createSceneLayer(makeApp(), URLS);
    const d = new SceneDisplay({
      files: new Set(URLS.keys()),
      load: (file, variant) => layer.load(file, variant),
      show: (art, fadeMs, band) => layer.show(art, fadeMs, band),
      release: (art) => layer.release(art),
      onShown: () => undefined,
      reducedMotion: () => true,
    });
    d.keepPrevious(true);
    control.fail.add("cabin");
    control.fail.add("wood_path");
    for (const [id, band] of [
      ["cabin", "low"],
      ["wood_path", "steady"],
      ["cart_camp", "steady"],
      ["wood_clearing", "steady"],
    ] as const) {
      void d.want(id, "en", { band });
      for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
    }
    expect(Object.keys(cache).filter((u) => u.includes("default"))).toEqual([]);
    expect(Object.keys(cache).length).toBeLessThanOrEqual(2);
  });
});
