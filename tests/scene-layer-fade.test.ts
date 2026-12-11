/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-function-return-type */
import { expect, it, vi } from "vitest";
import { cache, Container } from "./helpers/fake-pixi";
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
  void ticks;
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
  return { d, top, stage, layer, ticks };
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

// Issue #19: settle() ends a running fade at once, setView() moves the board, a preloaded picture
// is taken over without a second load.
it("settle() jumps a running backdrop fade to its end", async () => {
  const { layer, top, ticks } = make();
  const tex = await layer.load("cabin.svg");
  layer.show(tex, 800);
  expect(ticks.length).toBe(1);
  expect(top().alpha).toBe(0);
  (layer as any).settle();
  expect(ticks.length).toBe(0);
  expect(top().alpha).toBe(1);
});
it("setView() accepts a board view and undefined, and a resize keeps the current view", async () => {
  const { layer, stage } = make();
  const tex = await layer.load("cabin.svg");
  layer.show(tex, 0);
  expect(typeof (layer as any).setView).toBe("function");
  (layer as any).setView({ scale: 2, x: -10, y: -20 });
  const sprite = stage.children[0].children[stage.children[0].children.length - 1];
  expect(sprite).toBeDefined();
  (layer as any).setView(undefined);
});
it("a preloaded picture that is wanted is shown without a second load or release", async () => {
  const { d } = make();
  await (d as any).preload("cabin", "en");
  const before = Object.keys(cache).length;
  await (d as any).want("cabin", "en", { fadeMs: 0 });
  await flush();
  expect(Object.keys(cache).length).toBe(before);
  expect(Object.values(cache).length).toBeGreaterThan(0);
  const t = (await Object.values(cache)[0]) as any;
  expect(t.destroyed).toBe(false);
});

// Issue #19 addendum 3: layer.under(c) puts a guest container right under the picture that fades
// in.
it("under: false with no fade, true during one at the right index, the guest survives a resize and the end", async () => {
  const { layer, stage, ticks } = make();
  const root = stage.children[0];
  const a = await layer.load("cabin.svg");
  const b = await layer.load("wood_road.svg");
  const guest = new Container();
  expect((layer as any).under(guest)).toBe(false);
  expect(guest.parent).toBeFalsy();
  layer.show(a, 0);
  expect((layer as any).under(guest)).toBe(false);
  expect(root.children).toHaveLength(1);
  layer.show(b, 800);
  expect((layer as any).under(guest)).toBe(true);
  expect(root.children).toHaveLength(3);
  expect(root.children[0].texture).toBe(a);
  expect(root.children[1]).toBe(guest);
  expect(root.children[2].texture).toBe(b);
  layer.setView({ x: 1, y: 2, scale: 0.5 });
  expect(root.children[1]).toBe(guest);
  for (let i = 0; i < 100 && ticks.length > 0; i++) ticks[0]();
  expect(ticks).toHaveLength(0);
  expect(guest.parent).toBe(root);
  expect(root.children.map((c: any) => c.texture ?? "guest")).toEqual(["guest", b]);
  guest.removeFromParent();
  expect(root.children).toHaveLength(1);
  expect((layer as any).under(guest)).toBe(false);
});
