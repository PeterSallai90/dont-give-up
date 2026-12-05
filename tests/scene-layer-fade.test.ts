/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-function-return-type */
import { expect, it, vi } from "vitest";
import { createSceneLayer } from "../src/render/scene-layer";
import { SceneDisplay } from "../src/game/scene-display";

vi.mock("pixi.js", async () => await import("./helpers/fake-pixi"));

const flush = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
function make() {
  const stage = {
    children: [] as any[],
    addChildAt(c: any) {
      this.children.push(c);
    },
  };
  const ticks: any[] = [];
  const app: any = {
    stage,
    screen: { width: 1000, height: 600 },
    renderer: { resolution: 1, on() {} },
    ticker: {
      deltaMS: 16,
      add(f: any) {
        ticks.push(f);
      },
      remove(f: any) {
        ticks.splice(ticks.indexOf(f), 1);
      },
      start() {},
      stop() {},
    },
    render() {},
  };
  const urls = new Map([
    ["default.svg", "u/default"],
    ["cabin.svg", "u/cabin"],
    ["wood_road.svg", "u/wood_road"],
  ]);
  const layer = createSceneLayer(app, urls);
  const d = new SceneDisplay<any>({
    files: new Set(urls.keys()),
    load: (f) => layer.load(f),
    show: (a, ms) => layer.show(a, ms),
    release: (a) => layer.release(a),
    onShown() {},
    reducedMotion: () => false,
  });
  const top = () => {
    const c = stage.children[0].children;
    return c[c.length - 1];
  };
  return { d, top, stage };
}
it("A, B (fading), back to A within the fade", async () => {
  const { d, top } = make();
  d.want("cabin", "en");
  await flush();
  d.want("wood_road", "en");
  await flush();
  d.want("cabin", "en");
  await flush();
  const s = top();
  expect({ url: s.texture.url, destroyed: s.texture.destroyed }).toEqual({
    url: "u/cabin",
    destroyed: false,
  });
});
it("reset while default is on screen", async () => {
  const { d, top } = make();
  d.want(undefined, "en");
  await flush();
  d.reset();
  await flush();
  const s = top();
  expect({ url: s.texture.url, destroyed: s.texture.destroyed }).toEqual({
    url: "u/default",
    destroyed: false,
  });
});
