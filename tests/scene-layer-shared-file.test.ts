import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSceneLayer } from "../src/render/scene-layer";
import { cache, control, makeApp, resetPixi } from "./helpers/strict-pixi";
import { settle } from "./helpers/main-rig";

vi.mock("pixi.js", async () => await import("./helpers/strict-pixi"));

// #19 review round 2, finding M2: two users of one file (the old intro and the new one) share one
// Pixi load; one user releasing it must not destroy the texture of the other. The fake follows
// Pixi 8: a load reuses the cached promise, an unload waits for it, then deletes and destroys.

beforeEach(() => resetPixi());

const FILE = "beat_1.svg";
const make = (): ReturnType<typeof createSceneLayer> =>
  createSceneLayer(makeApp(), new Map([[FILE, "u/" + FILE]]));

describe("M2: two users of one file in the scene layer", () => {
  it("one releases when it lands, the other asked while it loaded: the other texture is live", async () => {
    const layer = make();
    control.hold.add(FILE);
    const a = layer.load(FILE);
    const b = layer.load(FILE);
    await settle(2);
    control.open(FILE);
    const [ta, tb] = await Promise.all([a, b]);
    layer.release(ta);
    await settle();
    expect(tb.destroyed).toBe(false);
  });

  it("one releases, the other loads before the unload is done: the texture it gets is live", async () => {
    const layer = make();
    const ta = await layer.load(FILE);
    layer.release(ta);
    const tb = await layer.load(FILE);
    await settle();
    expect(tb.destroyed).toBe(false);
  });

  it("a load after the release is done gets a live texture (guard)", async () => {
    const layer = make();
    layer.release(await layer.load(FILE));
    await settle();
    const tb = await layer.load(FILE);
    await settle();
    expect(tb.destroyed).toBe(false);
  });

  it("when every user has released the file, nothing stays cached (guard)", async () => {
    const layer = make();
    control.hold.add(FILE);
    const a = layer.load(FILE);
    const b = layer.load(FILE);
    control.open(FILE);
    const [ta, tb] = await Promise.all([a, b]);
    layer.release(ta);
    layer.release(tb);
    await settle();
    expect(Object.keys(cache)).toEqual([]);
    expect([ta.destroyed, tb.destroyed]).toEqual([true, true]);
  });
});
