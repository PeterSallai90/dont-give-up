/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPixiView } from "../src/game/pixi-view";
import { SceneDisplay } from "../src/game/scene-display";
import { SCENE_FILES, SCENE_URLS } from "../src/render/scene-files";
import { createSceneLayer } from "../src/render/scene-layer";
import { settle } from "./helpers/figure-api";
import { cache, decodeLog, makeApp, resetPixi, unloadLog } from "./helpers/strict-pixi";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #107 AC 9 on the real createPixiView (src/game/pixi-view.ts): the story's want keeps the last
// picture alive (keepPrevious on), the intro lets it go (keepPrevious off), and the figures follow
// show, reset and coverFigures. The scene layer is the real one on the strict Pixi fake.

beforeEach(() => resetPixi());

function rig() {
  const app = makeApp();
  const layer = createSceneLayer(app, SCENE_URLS);
  const display = new SceneDisplay<any>({
    files: SCENE_FILES,
    load: (file) => layer.load(file),
    show: (art, ms) => layer.show(art, ms),
    release: (art) => layer.release(art),
    onShown: () => undefined,
    reducedMotion: () => true,
  });
  const calls: string[] = [];
  const own: Promise<boolean>[] = [];
  const view = createPixiView<any>({
    app: { stage: { visible: true }, render: () => calls.push("render") },
    display,
    figures: {
      want: (id, shown, ownBackdrop) => {
        calls.push("want:" + String(id));
        own.push(ownBackdrop);
      },
      cover: (on) => calls.push("cover:" + on),
      reset: () => calls.push("reset"),
    },
    createIntroStage: () => ({
      load: () => Promise.resolve({}),
      release() {},
      draw() {},
      settle() {},
      snow: () => ({}) as any,
      end() {},
    }),
  });
  const url = (name: string) => SCENE_URLS.get(name + ".svg") as string;
  const decodes = (name: string) => decodeLog.filter((u) => u === url(name)).length;
  const unloads = (name: string) => unloadLog.filter((u) => u === url(name)).length;
  const visit = async (id: string) => {
    view.want(id, "en");
    await settle(12);
  };
  return { view, calls, own, visit, decodes, unloads, url };
}

describe("AC 9: the story view keeps the last picture, the intro does not", () => {
  it(
    "cabin, wood_path, cabin through the view " + "decodes cabin once and unloads nothing",
    async () => {
      const { visit, decodes, unloads, url } = rig();
      await visit("cabin");
      await visit("wood_path");
      await visit("cabin");
      expect(decodes("cabin")).toBe(1);
      expect(unloads("cabin") + unloads("wood_path")).toBe(0);
      expect(Object.keys(cache).sort()).toEqual([url("cabin"), url("wood_path")].sort());
    },
  );

  it("starting an intro lets the kept picture go", async () => {
    const { view, visit, unloads, url } = rig();
    await visit("cabin");
    await visit("wood_path");
    expect(unloads("cabin")).toBe(0);
    view.intro("en");
    await settle(12);
    expect(unloads("cabin")).toBe(1);
    expect(Object.keys(cache)).toEqual([url("wood_path")]);
  });
});

describe("AC 5, 6, 7: the figures follow the view", () => {
  it("want hands the scene and the answer of showsOwn to the figures", async () => {
    const { calls, own, visit } = rig();
    await visit("cabin");
    await visit("no_such_scene");
    expect(calls.filter((c) => c.startsWith("want:"))).toEqual([
      "want:cabin",
      "want:no_such_scene",
    ]);
    expect(await Promise.all(own)).toEqual([true, false]);
  });

  it("coverFigures covers and uncovers the figures", () => {
    const { view, calls } = rig();
    view.coverFigures(true);
    view.coverFigures(false);
    expect(calls).toEqual(["cover:true", "cover:false"]);
  });

  it("hiding the stage and a reset reset the figures, showing the stage does not", () => {
    const { view, calls } = rig();
    view.show(true);
    expect(calls).not.toContain("reset");
    view.show(false);
    expect(calls.filter((c) => c === "reset")).toHaveLength(1);
    view.reset(false);
    expect(calls.filter((c) => c === "reset")).toHaveLength(2);
  });
});
